import type { MachineCatalogueConflict, MachineCatalogueInput } from '../../../shared/types/machine.ts';
import type { Database } from '../../db/client.ts';
import { constraintViolation } from '../../db/errors.ts';
import { machineManufacturer, machineModel } from '../../db/schema/index.ts';
import { commitWhen } from '../../db/transaction.ts';
import { lockPendingSuggestion, resolveSuggestion, type ReviewRefusal } from './resolveSuggestion.ts';

// "Lisa kataloogi" for a machine: the approve form in the queue adds the model, and the
// manufacturer when it is new, together with the suggestion's outcome (decisions log §6). The
// admin has no other machine editor, so this is also how the real machine catalogue is entered.

export type ApproveMachineResult
  = | { kind: 'approved'; machineModelId: number; imagePath: string | null }
    | ReviewRefusal
    | { kind: 'unknownManufacturer' }
    | { kind: 'conflict'; conflict: MachineCatalogueConflict };

type Refused = Extract<ApproveMachineResult, { kind: 'unknownManufacturer' | 'conflict' }>;

const conflictReasons: Readonly<Record<string, MachineCatalogueConflict['reason']>> = {
  machine_manufacturer_name_uq: 'manufacturerNameTaken',
  machine_manufacturer_slug_uq: 'manufacturerSlugTaken',
  machine_model_manufacturer_name_uq: 'modelNameTaken',
  machine_model_manufacturer_slug_uq: 'modelSlugTaken',
};

// The constraints decide what is taken, so no check made beforehand can go stale. Each insert runs
// in a savepoint, so a violation leaves the transaction usable for the rollback that follows.
const insertOne = async (tx: Database, insert: (tx: Database) => Promise<{ id: number } | undefined>): Promise<number | Refused> => {
  try {
    const row = await tx.transaction(insert);
    if (!row) {
      throw new Error('Machine catalogue insert returned no row.');
    }
    return row.id;
  } catch (error) {
    const violation = constraintViolation(error);
    const reason = violation ? conflictReasons[violation.constraint] : undefined;
    if (reason) {
      return { kind: 'conflict', conflict: { reason } };
    }
    if (violation?.constraint === 'machine_model_manufacturer_id_machine_manufacturer_id_fk') {
      return { kind: 'unknownManufacturer' };
    }
    throw error;
  }
};

const manufacturerIdFor = (tx: Database, manufacturer: MachineCatalogueInput['manufacturer']): Promise<number | Refused> =>
  'id' in manufacturer
    ? Promise.resolve(manufacturer.id)
    : insertOne(tx, async inner => (await inner.insert(machineManufacturer).values(manufacturer).returning({ id: machineManufacturer.id }))[0]);

// Locked first, so the same form saved twice adds one model. Every refusal comes before the first
// write or is that write's own; commitWhen keeps the writes only when the whole approval went
// through, so that stays true whatever is added here later.
export const approveMachineSuggestion = (db: Database, id: number, input: MachineCatalogueInput): Promise<ApproveMachineResult> =>
  commitWhen(db, result => result.kind === 'approved', async (tx): Promise<ApproveMachineResult> => {
    const locked = await lockPendingSuggestion(tx, id, type => type === 'MACHINE_MODEL');
    if (locked.kind !== 'locked') {
      return locked;
    }
    const manufacturerId = await manufacturerIdFor(tx, input.manufacturer);
    if (typeof manufacturerId !== 'number') {
      return manufacturerId;
    }
    const modelId = await insertOne(tx, async inner => (await inner.insert(machineModel)
      .values({ manufacturerId, name: input.name, slug: input.slug, kind: input.kind })
      .returning({ id: machineModel.id }))[0]);
    if (typeof modelId !== 'number') {
      return modelId;
    }
    const resolved = await resolveSuggestion(tx, id, { status: 'APPROVED', machineModelId: modelId });
    return resolved.kind === 'resolved' ? { kind: 'approved', machineModelId: modelId, imagePath: resolved.imagePath } : resolved;
  });
