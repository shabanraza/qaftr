/** The activity log says nothing new until something follows "created". */
export function eventsToShow<T extends { type: string }>(events: T[] | undefined): T[] {
  return events?.some((event) => event.type !== 'created') ? events : []
}
