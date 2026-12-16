/* eslint-disable @typescript-eslint/no-require-imports -- o metro só empacota fontes chamadas com require(). */
// fontes do site: woff2 só com os caracteres latinos (português), ~29 kb cada em vez de ~330 kb.
// gerados a partir dos ttf de @expo-google-fonts/montserrat com o pyftsubset (fonttools).
export const fontSources = {
  Montserrat_400Regular: require('../../assets/fonts/Montserrat_400Regular.woff2'),
  Montserrat_500Medium: require('../../assets/fonts/Montserrat_500Medium.woff2'),
  Montserrat_600SemiBold: require('../../assets/fonts/Montserrat_600SemiBold.woff2'),
  Montserrat_700Bold: require('../../assets/fonts/Montserrat_700Bold.woff2'),
};
