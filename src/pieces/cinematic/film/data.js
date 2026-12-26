/** Loads the film's baked files. film.json describes them and names a file for each long part. */
export async function loadFilmData(assets) {
  const fill = async (value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    if (value.file) return assets.binary(value.file);
    const parts = await Promise.all(Object.entries(value).map(async ([key, part]) => [key, await fill(part)]));
    return Object.fromEntries(parts);
  };
  return fill(await assets.json('cinematic/film.json'));
}
