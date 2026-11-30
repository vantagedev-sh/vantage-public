/* The contract stores an outpost's `style` as an opaque number; the site reads it as an accent colour. */
export const ACCENTS = [["Lime", "#C6F432"], ["Blue", "#6EA8FE"], ["Violet", "#B79CFF"], ["Amber", "#F5B544"], ["Coral", "#FF7A70"]];
export const accentOf = style => ACCENTS[style % ACCENTS.length];
