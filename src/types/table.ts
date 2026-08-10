export interface TableDoc {
  id: string;
  name: string;
  capacity: number;
  eventId: string;
  ownerId: string;
  isPrincipal?: boolean; // Mesa de honor (novios/quinceañera y familia), se muestra destacada
}

export interface TableFormData {
  namePrefix: string; // Nombre base; con cantidad > 1 se numera "Nombre 1", "Nombre 2"...
  quantity: number;
  capacity: number;
  isPrincipal?: boolean; // Solo tiene sentido cuando quantity === 1
}
