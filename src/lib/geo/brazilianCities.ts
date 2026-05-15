// Coordenadas lat/lng de cidades brasileiras
// Chave: nome da cidade em lowercase sem acentos para matching
export const BRAZIL_CITY_COORDS: Record<string, [number, number]> = {
  // Capitais
  'porto alegre': [-30.0346, -51.2177],
  'sao paulo': [-23.5505, -46.6333],
  'rio de janeiro': [-22.9068, -43.1729],
  'brasilia': [-15.7975, -47.8919],
  'salvador': [-12.9714, -38.5014],
  'belo horizonte': [-19.9167, -43.9345],
  'curitiba': [-25.429, -49.2671],
  'manaus': [-3.1019, -60.025],
  'recife': [-8.0578, -34.8829],
  'belem': [-1.4558, -48.5044],
  'goiania': [-16.6799, -49.255],
  'sao luis': [-2.5297, -44.3028],
  'maceio': [-9.6658, -35.735],
  'natal': [-5.7945, -35.211],
  'teresina': [-5.0892, -42.8019],
  'campo grande': [-20.4435, -54.6478],
  'joao pessoa': [-7.1195, -34.845],
  'aracaju': [-10.9472, -37.0731],
  'macapa': [0.0349, -51.0694],
  'porto velho': [-8.7612, -63.9004],
  'rio branco': [-9.9747, -67.8096],
  'boa vista': [2.8235, -60.6753],
  'palmas': [-10.1689, -48.3317],
  'florianopolis': [-27.5954, -48.548],
  'vitoria': [-20.3155, -40.3128],
  'cuiaba': [-15.6014, -56.0979],
  'fortaleza': [-3.7319, -38.5267],

  // RS — Rio Grande do Sul
  'restinga seca': [-29.8197, -53.3745],
  'santa maria': [-29.6842, -53.8069],
  'caxias do sul': [-29.1681, -51.1794],
  'pelotas': [-31.7654, -52.3371],
  'canoas': [-29.9177, -51.1834],
  'santa cruz do sul': [-29.7173, -52.4252],
  'novo hamburgo': [-29.678, -51.1314],
  'sao leopoldo': [-29.76, -51.15],
  'passo fundo': [-28.2621, -52.4065],
  'gravatai': [-29.9436, -51.0279],
  'viamao': [-30.0814, -51.0233],
  'sapucaia do sul': [-29.8312, -51.1506],
  'cachoeirinha': [-29.9512, -51.0879],
  'rio grande': [-32.035, -52.0986],
  'santa rosa': [-27.8709, -54.4806],
  'bage': [-31.3289, -54.1011],
  'erechim': [-27.6339, -52.2731],
  'uruguaiana': [-29.7619, -57.0855],
  'alegrete': [-29.7846, -55.7919],
  'santana do livramento': [-30.8908, -55.5325],
  'livramento': [-30.8908, -55.5325],
  'cachoeira do sul': [-30.032, -52.893],
  'lajeado': [-29.4657, -51.9604],
  'ijui': [-28.3874, -53.9143],
  'cruz alta': [-28.6381, -53.6059],
  'santo angelo': [-28.2994, -54.2613],
  'imbe': [-29.9747, -50.1311],
  'torres': [-29.3364, -49.7264],
  'gramado': [-29.3783, -50.8732],
  'canela': [-29.3647, -50.8116],
  'sapiranga': [-29.6384, -51.0037],
  'alvorada': [-29.9911, -51.0801],
  'charqueadas': [-29.9611, -51.6217],
  'guaiba': [-30.1139, -51.3253],
  'eldorado do sul': [-30.086, -51.3806],
  'sao jeronimo': [-29.9642, -51.7228],
  'taquara': [-29.6519, -50.7823],
  'sao sebastiao do cai': [-29.5944, -51.3728],
  'dois irmaos': [-29.5836, -51.0889],
  'ivoti': [-29.6036, -51.1578],
  'estancia velha': [-29.6553, -51.1772],
  'esteio': [-29.857, -51.1806],
  'triunfo': [-29.9356, -51.7183],
  'montenegro': [-29.6906, -51.4617],
  'sao gabriel': [-30.3381, -54.3228],
  'quarai': [-30.3844, -56.4494],
  'capao do leao': [-31.7614, -52.4853],
  'jaguarao': [-32.5614, -53.3742],
  'piratini': [-31.4497, -53.1031],
  'rio pardo': [-29.9861, -52.3678],
  'venancio aires': [-29.6042, -52.1925],
  'candelaria': [-29.6708, -52.8028],
  'vera cruz': [-29.7194, -52.5158],
  'sobradinho': [-29.4136, -52.8264],
  'encantado': [-29.2333, -51.8667],
  'estrela': [-29.5, -51.9667],
  'bento goncalves': [-29.1697, -51.5169],
  'garibaldi': [-29.2569, -51.5358],
  'carlos barbosa': [-29.2994, -51.5025],
  'farroupilha': [-29.2261, -51.3489],
  'flores da cunha': [-29.0283, -51.1853],
  'antonio prado': [-28.8586, -51.2817],
  'veranopolis': [-28.9367, -51.5556],
  'nova prata': [-28.7839, -51.6086],
  'casca': [-28.5608, -51.9794],
  'tapejara': [-28.0667, -52.0167],
  'getulio vargas': [-27.8939, -52.2267],
  'marau': [-28.4494, -52.2],
  'soledade': [-28.8194, -52.5133],
  'espumoso': [-28.7286, -52.8542],
  'frederico westphalen': [-27.3594, -53.3961],
  'palmeira das missoes': [-27.8997, -53.3139],
  'tres de maio': [-27.7772, -54.2408],
  'sao borja': [-28.6614, -55.9811],
  'itaqui': [-29.1297, -56.5544],

  // SC — Santa Catarina
  'joinville': [-26.3044, -48.8487],
  'blumenau': [-26.9194, -49.0661],
  'sao jose': [-27.5933, -48.6447],
  'criciuma': [-28.6775, -49.3697],
  'chapeco': [-27.1008, -52.615],
  'itajai': [-26.9078, -48.6619],
  'lages': [-27.8158, -50.3258],
  'camboriu': [-27.0239, -48.6547],
  'balneario camboriu': [-26.9906, -48.6347],
  'brusque': [-27.0986, -48.9136],
  'cacador': [-26.7753, -50.9992],
  'concordia': [-27.2342, -52.0261],
  'xanxere': [-26.8758, -52.4003],
  'tubarao': [-28.4764, -49.0075],

  // PR — Paraná
  'londrina': [-23.3045, -51.1696],
  'maringa': [-23.425, -51.9386],
  'ponta grossa': [-25.0945, -50.1606],
  'cascavel': [-24.9578, -53.455],
  'sao jose dos pinhais': [-25.5356, -49.2067],
  'foz do iguacu': [-25.5478, -54.5882],
  'colombo': [-25.2919, -49.2239],
  'guarapuava': [-25.395, -51.4628],
  'paranagua': [-25.5194, -48.5086],
  'araucaria': [-25.5928, -49.4106],
  'toledo': [-24.7247, -53.7422],
  'apucarana': [-23.5503, -51.4611],

  // SP — São Paulo
  'guarulhos': [-23.4628, -46.5328],
  'campinas': [-22.9099, -47.0626],
  'sao bernardo do campo': [-23.6939, -46.565],
  'santo andre': [-23.6639, -46.5383],
  'osasco': [-23.5325, -46.7919],
  'ribeirao preto': [-21.1775, -47.8103],
  'sorocaba': [-23.5015, -47.4526],
  'mogi das cruzes': [-23.5228, -46.1875],
  'sao jose dos campos': [-23.1794, -45.8869],
  'santos': [-23.9618, -46.3322],
  'sao jose do rio preto': [-20.8197, -49.3794],
  'franca': [-20.5386, -47.4008],
  'bauru': [-22.3147, -49.0608],
  'jundiai': [-23.1864, -46.8842],
  'piracicaba': [-22.7289, -47.6481],
  'presidente prudente': [-22.1208, -51.3886],

  // MG
  'uberlandia': [-18.9186, -48.2772],
  'contagem': [-19.9317, -44.0536],
  'juiz de fora': [-21.7642, -43.3503],
  'betim': [-19.9681, -44.1983],
  'montes claros': [-16.7286, -43.8619],
  'divinopolis': [-20.1394, -44.8839],
  'ipatinga': [-19.4683, -42.5369],

  // RJ
  'sao goncalo': [-22.8269, -43.0539],
  'duque de caxias': [-22.7856, -43.3117],
  'nova iguacu': [-22.7594, -43.4511],
  'niteroi': [-22.8833, -43.1036],
  'petropolis': [-22.505, -43.1786],
  'volta redonda': [-22.5231, -44.1053],
  'macae': [-22.3706, -41.7869],

  // GO
  'aparecida de goiania': [-16.8253, -49.2439],
  'anapolis': [-16.3281, -48.9528],
  'rio verde': [-17.7978, -50.9253],

  // BA
  'feira de santana': [-12.2664, -38.9663],
  'vitoria da conquista': [-14.8661, -40.8444],
  'camacari': [-12.6983, -38.3244],
  'itabuna': [-14.7861, -39.28],
  'ilheus': [-14.7919, -39.0378],

  // PE
  'caruaru': [-8.2839, -35.9758],
  'petrolina': [-9.3978, -40.4997],
  'olinda': [-7.9983, -34.8511],

  // CE
  'caucaia': [-3.7369, -38.6531],
  'juazeiro do norte': [-7.2131, -39.3153],
  'sobral': [-3.6878, -40.3497],
};

export function normalizeCityName(city: string): string {
  return city
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function getCityCoords(city: string): [number, number] | null {
  const key = normalizeCityName(city);
  if (BRAZIL_CITY_COORDS[key]) return BRAZIL_CITY_COORDS[key];
  for (const [k, coords] of Object.entries(BRAZIL_CITY_COORDS)) {
    if (key.includes(k) || k.includes(key)) return coords;
  }
  return null;
}
