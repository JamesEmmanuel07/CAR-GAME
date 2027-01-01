/** Opens the flat handling track, without the race or its interface. */
export const isTestScene =
  new URLSearchParams(window.location.search).get('scene') === 'test'
