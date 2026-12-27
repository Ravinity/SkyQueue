// Compare the same words on both sides, including dashes typed by iOS.
export const searchText=s=>s.normalize('NFKC').toLowerCase().replace(/[\s\p{Dash}]+/gu,' ').trim();
