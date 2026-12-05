/**
 * Sumber data tunggal katalog Browse All ada di `api/_lib/browseCategories.ts`.
 *
 * Vercel mengompilasi setiap berkas `api/**` sebagai unit ESM mandiri dan tidak
 * boleh mengimpor relatif ke luar `api/`, sehingga data kanonik harus tetap di
 * dalam `api/`. Frontend memakai re-export ini agar Vite dan TypeScript tetap
 * membaca katalog yang sama tanpa salinan kedua.
 */
export {
  BROWSE_CATEGORIES,
  BROWSE_CATEGORY_IDS,
  GENRE_ARTISTS,
  categorySourcesFor,
  findBrowseCategory,
  genreArtistsFor,
  type BrowseCategoryDefinition,
  type CategorySource,
  type CategorySourceKind,
  type DurationRange,
} from '../api/_lib/browseCategories'
