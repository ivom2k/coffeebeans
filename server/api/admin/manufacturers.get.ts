import type { ManufacturerOption } from '../../../shared/types/machine.ts';
import { listManufacturers } from '../../features/machine/listManufacturers.ts';

export default defineEventHandler(async (event): Promise<ManufacturerOption[]> => {
  requireAdmin(event);
  return listManufacturers(useDb());
});
