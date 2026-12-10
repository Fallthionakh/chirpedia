/** Patient names are stored and typed in upper case; the database trigger enforces the same rule. */
export const upperName = (value: string) => value.toLocaleUpperCase("fr");
