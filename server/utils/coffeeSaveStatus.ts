import type { SaveCoffeeResult } from '../features/catalogue/saveCoffee.ts';

// The admin coffee save's outcome as HTTP, shared by create, update and the approval of a coffee
// suggestion. A conflict carries its reason in `data`, which the form shows on the field it
// concerns.
export const coffeeSaveError = (result: Exclude<SaveCoffeeResult, { kind: 'saved' }>) => {
  switch (result.kind) {
    case 'notFound':
      return createError({ statusCode: 404, statusMessage: 'Coffee not found' });
    case 'unknownBrand':
      return createError({ statusCode: 422, statusMessage: 'Unknown brand' });
    case 'conflict':
      return createError({ statusCode: 409, statusMessage: 'Coffee conflict', data: result.conflict });
  }
};

export const savedCoffeeId = (result: SaveCoffeeResult): number => {
  if (result.kind === 'saved') {
    return result.id;
  }
  throw coffeeSaveError(result);
};
