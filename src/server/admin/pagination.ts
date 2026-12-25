export interface Page<T> {
  elements: T[];
  total: number;
  page: number;
  parPage: number;
  pages: number;
}

export function paginer<T>(
  elements: T[],
  total: number,
  { page, parPage }: { page: number; parPage: number },
): Page<T> {
  return { elements, total, page, parPage, pages: Math.ceil(total / parPage) };
}

export function decalage({ page, parPage }: { page: number; parPage: number }) {
  return { skip: (page - 1) * parPage, take: parPage };
}
