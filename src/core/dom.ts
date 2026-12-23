/** Elemen pertama yang cocok; dipakai untuk elemen yang pasti ada di index.html. */
export const $ = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = document) => root.querySelector<T>(selector)!;
