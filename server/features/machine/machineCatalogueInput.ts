import { z } from 'zod';
import type { MachineCatalogueInput } from '../../../shared/types/machine.ts';
import { maxSlugLength } from '../../../shared/utils/slug.ts';
import { machineKinds } from '../../db/schema/index.ts';
import { slugSchema } from '../catalogue/catalogueInput.ts';
import { textSchema } from '../security/textInput.ts';

// The machine approve form in the suggestion queue (decisions log §6). Lengths and slugs as the
// columns allow, so a bad value is a 400 rather than a failed insert.
export const machineCatalogueInputSchema = z.strictObject({
  manufacturer: z.union([
    z.strictObject({ id: z.number().int().positive() }),
    z.strictObject({ name: textSchema({ min: 1, max: 100 }), slug: slugSchema(maxSlugLength.machine) }),
  ]),
  name: textSchema({ min: 1, max: 100 }),
  slug: slugSchema(maxSlugLength.machine),
  kind: z.enum(machineKinds),
}) satisfies z.ZodType<MachineCatalogueInput>;
