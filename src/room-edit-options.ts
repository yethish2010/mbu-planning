/** Keep a legacy or inactive room type selectable while editing an existing room. */
export function withCurrentRoomType(options: string[], currentType: string): string[] {
  return currentType && !options.includes(currentType) ? [...options, currentType] : options;
}
