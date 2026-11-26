/** RH rights depend on a protected account poste, never on permission templates. */
export function rhAccess(poste: string | null | undefined, staff: boolean) {
  return {
    canRead: staff,
    canManageAgents: staff && poste === "chef_de_service",
    canManageCalendar: staff && (poste === "major_de_service" || poste === "surveillant_de_service"),
  };
}

export function canReadRhAgent(userId: string | undefined, linkedUserId: string | null | undefined, manager: boolean) {
  return manager || (!!userId && linkedUserId === userId);
}