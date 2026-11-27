/** RH rights come from the responsibilities of the account's postes, never from the person or permission templates. */
export function rhAccess(flags: { fiches: boolean; calendrier: boolean } | null | undefined, staff: boolean) {
  return {
    canRead: staff,
    canManageAgents: staff && !!flags?.fiches,
    canManageCalendar: staff && !!flags?.calendrier,
  };
}

export function canReadRhAgent(userId: string | undefined, linkedUserId: string | null | undefined, manager: boolean) {
  return manager || (!!userId && linkedUserId === userId);
}
