import type { Metadata } from 'next';
import LibraryBrowser from '@/components/LibraryBrowser';
import { getDb } from '@/lib/db';
import { filtersFromParams, parseLibraryParams, type SearchParamsRecord } from '@/lib/library-params';
import { getLibraryFacets, getPublicLists, listSongs } from '@/lib/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Biblioteca',
  description: 'Busca, filtra y ordena canciones .sloopsong de la comunidad del FM-1.',
};

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  const sp = await searchParams;
  const params = parseLibraryParams(sp);
  const db = await getDb();
  const [data, lists, facets] = await Promise.all([
    listSongs(db, filtersFromParams(params)),
    getPublicLists(db),
    getLibraryFacets(db),
  ]);

  return <LibraryBrowser initialParams={params} initialData={data} facets={facets} lists={lists} />;
}
