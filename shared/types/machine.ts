// What the machine endpoints return. The catalogue holds only approved models (decisions
// log §3), so it is the same for every visitor.

export type MachineKind = 'AUTOMATIC' | 'PORTAFILTER';

// A catalogue model, as every list names it: manufacturer, then model.
export type MachineModelRef = { modelId: number; manufacturerName: string; modelName: string; kind: MachineKind };

// One of the signed-in user's machines, which are what the rating form offers. Ratings point
// at the model, not at this entry, so it can be renamed or removed freely.
export type MyMachine = MachineModelRef & { id: number; nickname: string | null };

export type MyMachineInput = { machineModelId: number; nickname: string | null };

// The admin's manufacturer picker in the machine approve form.
export type ManufacturerOption = { id: number; name: string; slug: string };

// A model added to the catalogue from a suggestion: under a manufacturer picked from the list or
// created with it in the same save.
export type MachineCatalogueInput = {
  manufacturer: { id: number } | { name: string; slug: string };
  name: string;
  slug: string;
  kind: MachineKind;
};

// Why that save was refused with 409; the form shows it on the field it concerns.
export type MachineCatalogueConflict = {
  reason: 'manufacturerNameTaken' | 'manufacturerSlugTaken' | 'modelNameTaken' | 'modelSlugTaken';
};
