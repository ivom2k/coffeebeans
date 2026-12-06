import type { ManufacturerOption } from '../../../shared/types/machine.ts';
import type { Database } from '../../db/client.ts';
import { machineManufacturer } from '../../db/schema/index.ts';

// Estonian order, as the machine lists use.
const collator = new Intl.Collator('et', { numeric: true });

// Every manufacturer, for the machine approve form's picker in the suggestion queue.
export const listManufacturers = async (db: Database): Promise<ManufacturerOption[]> =>
  (await db.select({ id: machineManufacturer.id, name: machineManufacturer.name, slug: machineManufacturer.slug }).from(machineManufacturer))
    .toSorted((a, b) => collator.compare(a.name, b.name));
