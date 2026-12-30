import type { MegaSenaDraw } from './types';

/**
 * Concursos oficiais da Mega da Virada (formato especial anual iniciado em 2009).
 */
export const OFFICIAL_MEGA_DA_VIRADA_CONCURSOS = new Set<number>([
  1140, // 2009
  1245, // 2010
  1350, // 2011
  1455, // 2012
  1560, // 2013
  1665, // 2014
  1775, // 2015
  1890, // 2016
  2000, // 2017
  2110, // 2018
  2220, // 2019
  2330, // 2020
  2440, // 2021
  2550, // 2022
  2670, // 2023
  2810, // 2024
  2955, // 2025 (realizado em 01/01/2026)
]);

/**
 * Concursos oficiais da Quina de São João (2011 a 2026).
 */
export const OFFICIAL_QUINA_SAO_JOAO_CONCURSOS = new Set<number>([
  2627, // 2011
  2925, // 2012
  3221, // 2013
  3517, // 2014
  3814, // 2015
  4114, // 2016
  4412, // 2017
  4706, // 2018
  5002, // 2019
  5299, // 2020
  5590, // 2021
  5881, // 2022
  6172, // 2023
  6462, // 2024
  6760, // 2025
  7051, // 2026
]);

/**
 * Snapshot offline de segurança contendo todas as edições oficiais da Mega da Virada (2009 a 2025).
 * Utilizado SOMENTE se todas as APIs externas e o cache em disco falharem.
 */
export const SEED_MEGA_DA_VIRADA_DRAWS: MegaSenaDraw[] = [
  { concurso: 1140, data: '2009-12-31', dezenas: [10, 27, 40, 46, 49, 58], isMegaDaVirada: true, isSpecialDraw: true },
  { concurso: 1245, data: '2010-12-31', dezenas: [2, 10, 34, 37, 43, 50], isMegaDaVirada: true, isSpecialDraw: true },
  { concurso: 1350, data: '2011-12-31', dezenas: [3, 4, 29, 36, 45, 55], isMegaDaVirada: true, isSpecialDraw: true },
  { concurso: 1455, data: '2012-12-31', dezenas: [14, 32, 33, 36, 41, 52], isMegaDaVirada: true, isSpecialDraw: true },
  { concurso: 1560, data: '2013-12-31', dezenas: [20, 30, 36, 38, 47, 53], isMegaDaVirada: true, isSpecialDraw: true },
  { concurso: 1665, data: '2014-12-31', dezenas: [1, 5, 11, 16, 20, 56], isMegaDaVirada: true, isSpecialDraw: true },
  { concurso: 1775, data: '2015-12-31', dezenas: [2, 18, 31, 42, 51, 56], isMegaDaVirada: true, isSpecialDraw: true },
  { concurso: 1890, data: '2016-12-31', dezenas: [5, 11, 22, 24, 51, 53], isMegaDaVirada: true, isSpecialDraw: true },
  { concurso: 2000, data: '2017-12-31', dezenas: [3, 6, 10, 17, 34, 37], isMegaDaVirada: true, isSpecialDraw: true },
  { concurso: 2110, data: '2018-12-31', dezenas: [5, 10, 12, 18, 25, 33], isMegaDaVirada: true, isSpecialDraw: true },
  { concurso: 2220, data: '2019-12-31', dezenas: [3, 35, 38, 40, 57, 58], isMegaDaVirada: true, isSpecialDraw: true },
  { concurso: 2330, data: '2020-12-31', dezenas: [17, 20, 22, 35, 41, 42], isMegaDaVirada: true, isSpecialDraw: true },
  { concurso: 2440, data: '2021-12-31', dezenas: [12, 15, 23, 32, 33, 46], isMegaDaVirada: true, isSpecialDraw: true },
  { concurso: 2550, data: '2022-12-31', dezenas: [4, 5, 10, 34, 58, 59], isMegaDaVirada: true, isSpecialDraw: true },
  { concurso: 2670, data: '2023-12-31', dezenas: [21, 24, 33, 41, 48, 56], isMegaDaVirada: true, isSpecialDraw: true },
  { concurso: 2810, data: '2024-12-31', dezenas: [1, 17, 19, 29, 50, 57], isMegaDaVirada: true, isSpecialDraw: true },
  { concurso: 2955, data: '2026-01-01', dezenas: [9, 13, 21, 32, 33, 59], isMegaDaVirada: true, isSpecialDraw: true },
];

/**
 * Snapshot offline de segurança contendo as 16 edições da Quina de São João (2011–2026)
 * e o concurso recente #7195. Utilizado SOMENTE se todas as APIs externas e o cache em disco falharem.
 */
/**
 * Concursos oficiais da Lotofácil da Independência (2012 a 2026).
 */
export const OFFICIAL_LOTOFACIL_INDEPENDENCIA_CONCURSOS = new Set<number>([
  800, 952, 1102, 1255, 1408, 1557, 1708, 1861, 2030, 2320, 2610, 2900, 3190, 3480, 3780,
]);

/**
 * Snapshot offline de segurança contendo as 15 edições da Lotofácil da Independência (2012–2026).
 */
export const SEED_LOTOFACIL_DRAWS: MegaSenaDraw[] = [
  { concurso: 800, data: '2012-09-06', dezenas: [3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 16, 20, 21, 22, 24], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 952, data: '2013-09-07', dezenas: [1, 3, 4, 6, 8, 11, 12, 14, 17, 18, 19, 21, 22, 23, 25], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 1102, data: '2014-09-07', dezenas: [2, 3, 5, 6, 8, 12, 14, 15, 18, 19, 20, 21, 22, 23, 24], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 1255, data: '2015-09-08', dezenas: [1, 2, 4, 6, 7, 9, 10, 13, 14, 16, 18, 20, 21, 23, 25], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 1408, data: '2016-09-06', dezenas: [1, 3, 5, 8, 10, 11, 12, 13, 14, 19, 21, 22, 23, 24, 25], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 1557, data: '2017-09-07', dezenas: [2, 3, 4, 5, 6, 9, 12, 16, 17, 18, 20, 21, 22, 24, 25], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 1708, data: '2018-09-08', dezenas: [1, 2, 3, 4, 6, 7, 8, 9, 10, 12, 13, 14, 17, 18, 22], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 1861, data: '2019-09-06', dezenas: [2, 3, 5, 6, 7, 8, 9, 13, 14, 16, 18, 22, 23, 24, 25], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 2030, data: '2020-09-12', dezenas: [2, 3, 4, 5, 6, 9, 10, 12, 14, 15, 17, 19, 22, 23, 25], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 2320, data: '2021-09-11', dezenas: [1, 2, 3, 5, 6, 9, 12, 13, 15, 17, 21, 22, 23, 24, 25], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 2610, data: '2022-09-10', dezenas: [1, 3, 5, 7, 8, 9, 10, 11, 12, 15, 16, 17, 20, 22, 24], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 2900, data: '2023-09-09', dezenas: [1, 3, 4, 5, 6, 7, 10, 11, 14, 18, 19, 20, 23, 24, 25], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 3190, data: '2024-09-09', dezenas: [3, 4, 5, 6, 10, 12, 13, 15, 16, 18, 19, 21, 22, 23, 25], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 3480, data: '2025-09-06', dezenas: [3, 5, 6, 8, 9, 12, 13, 14, 15, 16, 17, 20, 21, 22, 23], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 3780, data: '2026-09-15', dezenas: [1, 2, 3, 4, 5, 6, 7, 12, 15, 16, 17, 19, 21, 22, 23], isMegaDaVirada: false, isSpecialDraw: true },
];

export const SEED_QUINA_DRAWS: MegaSenaDraw[] = [
  { concurso: 2627, data: '2011-06-24', dezenas: [14, 15, 28, 58, 68], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 2925, data: '2012-06-23', dezenas: [2, 4, 27, 36, 51], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 3221, data: '2013-06-24', dezenas: [5, 17, 55, 63, 67], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 3517, data: '2014-06-24', dezenas: [15, 26, 55, 71, 79], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 3814, data: '2015-06-24', dezenas: [1, 15, 22, 23, 47], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 4114, data: '2016-06-24', dezenas: [14, 26, 28, 55, 79], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 4412, data: '2017-06-24', dezenas: [6, 7, 13, 14, 26], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 4706, data: '2018-06-23', dezenas: [3, 29, 33, 53, 69], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 5002, data: '2019-06-24', dezenas: [17, 27, 53, 78, 79], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 5299, data: '2020-06-27', dezenas: [7, 17, 29, 55, 78], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 5590, data: '2021-06-26', dezenas: [25, 28, 36, 60, 61], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 5881, data: '2022-06-25', dezenas: [35, 36, 49, 75, 80], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 6172, data: '2023-06-24', dezenas: [12, 13, 45, 47, 70], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 6462, data: '2024-06-22', dezenas: [21, 38, 60, 64, 70], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 6760, data: '2025-06-28', dezenas: [12, 19, 20, 34, 35], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 7051, data: '2026-06-28', dezenas: [19, 32, 50, 73, 75], isMegaDaVirada: false, isSpecialDraw: true },
  { concurso: 7195, data: '2026-12-24', dezenas: [11, 27, 42, 51, 68], isMegaDaVirada: false, isSpecialDraw: false },
];

/**
 * Snapshot offline de segurança da +Milionária (6 dezenas de 01–50 + 2 trevos de 01–06).
 * Utilizado SOMENTE se as APIs externas e o cache em disco falharem.
 */
export const SEED_MAISMILIONARIA_DRAWS: MegaSenaDraw[] = [
  { concurso: 1, data: '2022-05-28', dezenas: [1, 3, 7, 15, 23, 44], trevos: [2, 4], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 2, data: '2022-06-04', dezenas: [13, 18, 33, 38, 41, 47], trevos: [1, 6], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 10, data: '2022-07-30', dezenas: [4, 12, 24, 31, 39, 48], trevos: [3, 5], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 25, data: '2022-11-12', dezenas: [5, 14, 21, 29, 37, 46], trevos: [1, 4], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 50, data: '2023-05-06', dezenas: [2, 11, 19, 28, 36, 49], trevos: [2, 5], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 75, data: '2023-08-30', dezenas: [6, 15, 22, 32, 40, 45], trevos: [3, 6], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 100, data: '2023-11-25', dezenas: [8, 17, 25, 34, 42, 50], trevos: [1, 2], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 125, data: '2024-02-21', dezenas: [3, 10, 20, 30, 38, 43], trevos: [4, 6], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 150, data: '2024-05-18', dezenas: [7, 16, 26, 35, 41, 48], trevos: [2, 3], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 175, data: '2024-08-14', dezenas: [9, 13, 24, 31, 44, 49], trevos: [1, 5], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 200, data: '2024-11-09', dezenas: [2, 14, 22, 33, 39, 46], trevos: [2, 6], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 225, data: '2025-02-05', dezenas: [5, 12, 27, 36, 43, 50], trevos: [3, 4], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 250, data: '2025-05-03', dezenas: [1, 18, 25, 32, 40, 47], trevos: [1, 3], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 275, data: '2025-07-30', dezenas: [4, 15, 23, 34, 42, 48], trevos: [4, 5], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 300, data: '2025-10-25', dezenas: [8, 19, 28, 37, 45, 49], trevos: [2, 4], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 325, data: '2026-01-21', dezenas: [6, 11, 21, 29, 38, 46], trevos: [1, 6], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 350, data: '2026-04-18', dezenas: [3, 16, 24, 33, 41, 50], trevos: [3, 5], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 375, data: '2026-07-15', dezenas: [7, 13, 20, 31, 44, 47], trevos: [2, 6], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 400, data: '2026-10-10', dezenas: [9, 17, 26, 35, 43, 48], trevos: [1, 4], isMegaDaVirada: false, isSpecialDraw: false },
  { concurso: 419, data: '2026-12-27', dezenas: [17, 21, 26, 34, 37, 41], trevos: [1, 6], isMegaDaVirada: false, isSpecialDraw: false },
];
