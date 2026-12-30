const foldVn = (v) =>
  String(v || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();

export const haversineKm = (lat1, lng1, lat2, lng2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export const calcRoadDistanceKm = (lat1, lng1, lat2, lng2, minKm = 2) => {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return minKm;
  }
  const raw = haversineKm(lat1, lng1, lat2, lng2);
  return Math.max(minKm, Math.round(raw * 1.25));
};

export const AREA_DIRECTORY = {
  'Thành phố Hà Nội': {
    'Quận Hoàn Kiếm': {
      'Phường Tràng Tiền': {
        storeName: 'WinMart Vincom Center Bà Triệu',
        storeAddress: 'Tầng 1, TTTM Vincom Center, 191 Bà Triệu, P. Lê Đại Hành, Q. Hai Bà Trưng, TP. Hà Nội',
        storePhone: '0247 1066866',
        storeLat: 21.0117,
        storeLng: 105.8492,
        destLat: 21.0245,
        destLng: 105.8555,
        distanceKm: 2,
      },
      'Phường Hàng Bài': {
        storeName: 'WinMart Vincom Center Bà Triệu',
        storeAddress: 'Tầng 1, TTTM Vincom Center, 191 Bà Triệu, P. Lê Đại Hành, Q. Hai Bà Trưng, TP. Hà Nội',
        storePhone: '0247 1066866',
        storeLat: 21.0117,
        storeLng: 105.8492,
        destLat: 21.023,
        destLng: 105.8515,
        distanceKm: 2,
      },
    },
    'Quận Hai Bà Trưng': {
      'Phường Lê Đại Hành': {
        storeName: 'WinMart Vincom Center Bà Triệu',
        storeAddress: 'Tầng 1, TTTM Vincom Center, 191 Bà Triệu, P. Lê Đại Hành, Q. Hai Bà Trưng, TP. Hà Nội',
        storePhone: '0247 1066866',
        storeLat: 21.0117,
        storeLng: 105.8492,
        destLat: 21.011,
        destLng: 105.8485,
        distanceKm: 1,
      },
      'Phường Vĩnh Tuy': {
        storeName: 'WinMart Times City',
        storeAddress: 'Tầng hầm B1, TTTM Vincom Mega Mall Times City, 458 Minh Khai, Q. Hai Bà Trưng, TP. Hà Nội',
        storePhone: '0247 1066866',
        storeLat: 20.9949,
        storeLng: 105.8686,
        destLat: 20.999,
        destLng: 105.875,
        distanceKm: 2,
      },
    },
  },
  'Thành phố Huế': {
    'Quận Thuận Hóa': {
      'Phường Vĩnh Ninh': {
        storeName: 'WinMart Vincom Plaza Huế',
        storeAddress: 'Tầng hầm TTTM Vincom Plaza Huế, Số 50A Hùng Vương, Q. Thuận Hóa, Thành phố Huế',
        storePhone: '0247 1066866',
        storeLat: 16.4637,
        storeLng: 107.5955,
        destLat: 16.4622,
        destLng: 107.5898,
        distanceKm: 2,
      },
      'Phường Phú Hội': {
        storeName: 'WinMart Vincom Plaza Huế',
        storeAddress: 'Tầng hầm TTTM Vincom Plaza Huế, Số 50A Hùng Vương, Q. Thuận Hóa, Thành phố Huế',
        storePhone: '0247 1066866',
        storeLat: 16.4637,
        storeLng: 107.5955,
        destLat: 16.4648,
        destLng: 107.595,
        distanceKm: 1,
      },
      'Phường An Cựu': {
        storeName: 'WinMart+ 47 Hồ Đắc Di',
        storeAddress: 'Số 47 Hồ Đắc Di, P. An Cựu, Q. Thuận Hóa, Thành phố Huế',
        storePhone: '0247 1066866',
        storeLat: 16.4508,
        storeLng: 107.5994,
        destLat: 16.452,
        destLng: 107.598,
        distanceKm: 2,
      },
    },
    'Quận Phú Xuân': {
      'Phường Kim Long': {
        storeName: 'WinMart+ 156 Nguyễn Trãi',
        storeAddress: 'Số 156 Nguyễn Trãi, Q. Phú Xuân, Thành phố Huế',
        storePhone: '0247 1066866',
        storeLat: 16.4754,
        storeLng: 107.5718,
        destLat: 16.4625,
        destLng: 107.552,
        distanceKm: 3,
      },
      'Phường Hương Long': {
        storeName: 'WinMart+ 156 Nguyễn Trãi',
        storeAddress: 'Số 156 Nguyễn Trãi, Q. Phú Xuân, Thành phố Huế',
        storePhone: '0247 1066866',
        storeLat: 16.4754,
        storeLng: 107.5718,
        destLat: 16.462,
        destLng: 107.535,
        distanceKm: 4,
      },
      'Phường Phú Xuân': {
        storeName: 'WinMart+ 27 Mai Thúc Loan',
        storeAddress: 'Số 27 Mai Thúc Loan, P. Phú Xuân, Q. Phú Xuân, Thành phố Huế',
        storePhone: '0247 1066866',
        storeLat: 16.4731,
        storeLng: 107.5833,
        destLat: 16.471,
        destLng: 107.582,
        distanceKm: 2,
      },
    },
  },
  'Thành phố Hồ Chí Minh': {
    'Quận 1': {
      'Phường Bến Nghé': {
        storeName: 'WinMart Đồng Khởi',
        storeAddress: 'Tầng hầm TTTM Vincom Center, 72 Lê Thánh Tôn, P. Bến Nghé, Quận 1, TP. Hồ Chí Minh',
        storePhone: '0247 1066866',
        storeLat: 10.7782,
        storeLng: 106.7019,
        destLat: 10.7795,
        destLng: 106.7035,
        distanceKm: 2,
      },
      'Phường Đa Kao': {
        storeName: 'WinMart Đồng Khởi',
        storeAddress: 'Tầng hầm TTTM Vincom Center, 72 Lê Thánh Tôn, P. Bến Nghé, Quận 1, TP. Hồ Chí Minh',
        storePhone: '0247 1066866',
        storeLat: 10.7782,
        storeLng: 106.7019,
        destLat: 10.7885,
        destLng: 106.6985,
        distanceKm: 3,
      },
    },
  },
  'Thành phố Đà Nẵng': {
    'Quận Hải Châu': {
      'Phường Thạch Thang': {
        storeName: 'WinMart+ 357 Ông Ích Khiêm',
        storeAddress: 'Số 357 Ông Ích Khiêm, P. Hải Châu II, Q. Hải Châu, TP. Đà Nẵng',
        storePhone: '0247 1066866',
        storeLat: 16.0694,
        storeLng: 108.2156,
        destLat: 16.0748,
        destLng: 108.2188,
        distanceKm: 2,
      },
    },
  },
  'Tỉnh Gia Lai': {
    'Thành phố Pleiku': {
      'Phường Hội Thương': {
        storeName: 'WinMart Vincom Plaza Pleiku',
        storeAddress: 'Tầng 2, TTTM Vincom Plaza Pleiku, 53 Quang Trung, P. Hội Thương, TP. Pleiku, Tỉnh Gia Lai',
        storePhone: '0247 1066866',
        storeLat: 13.9792,
        storeLng: 108.0072,
        destLat: 13.9795,
        destLng: 108.0068,
        distanceKm: 2,
      },
    },
  },
};

export const FALLBACK_VN_ADDRESS_TREE = Object.entries(AREA_DIRECTORY).map(([pName, districtsObj]) => ({
  n: pName,
  d: Object.entries(districtsObj).map(([dName, wardsObj]) => ({
    n: dName,
    w: Object.keys(wardsObj),
  })),
}));

const DISTRICT_COORDS = {
  // Gia Lai
  pleiku: [13.9792, 108.0072],
  'mang yang': [13.9917, 108.25],
  'dak doa': [14.0186, 108.1117],
  'an khe': [13.9531, 108.6542],
  'ayun pa': [13.3894, 108.4408],
  'chu se': [13.6946, 108.0815],
  'chu prng': [13.7364, 107.8825],
  'chu prong': [13.7364, 107.8825],
  'ia grai': [13.9844, 107.8617],
  'duc co': [13.788, 107.6697],
  'chu pah': [14.1292, 107.9472],
  kbang: [14.1511, 108.6106],
  'kong chro': [13.8069, 108.5917],
  'krong pa': [13.2358, 108.6458],
  'dak po': [13.9631, 108.5458],
  'ia pa': [13.5244, 108.4978],
  'phu thien': [13.5036, 108.2994],
  // Đắk Lắk & Tây Nguyên
  'buon ma thuot': [12.6819, 108.0424],
  'buon ho': [12.9125, 108.2647],
  'ea kar': [12.8156, 108.4592],
  'cu mgar': [12.8511, 108.0672],
  'kon tum': [14.3545, 108.0076],
  'gia nghia': [12.0042, 107.6907],
  'da lat': [11.9404, 108.4583],
  'bao loc': [11.5479, 107.8077],
  // Huế
  'thuan hoa': [16.4637, 107.5955],
  'phu xuan': [16.4731, 107.5833],
  'huong thuy': [16.4106, 107.6647],
  'huong tra': [16.5194, 107.4792],
  'phu vang': [16.4533, 107.7022],
  'phu loc': [16.2719, 107.8686],
  'phong dien': [16.5833, 107.35],
  'quang dien': [16.5667, 107.5],
  'a luoi': [16.2719, 107.2308],
  // Đà Nẵng & Miền Trung
  'hai chau': [16.0694, 108.2156],
  'son tra': [16.0861, 108.2414],
  'ngu hanh son': [16.0172, 108.2572],
  'lien chieu': [16.0772, 108.1517],
  'cam le': [16.0144, 108.1981],
  'tam ky': [15.5647, 108.481],
  'hoi an': [15.8801, 108.338],
  'quang ngai': [15.118, 108.8047],
  'quy nhon': [13.7597, 109.2189],
  'tuy hoa': [13.0955, 109.3209],
  'nha trang': [12.2388, 109.1967],
  'dong ha': [16.8094, 107.1003],
  'dong hoi': [17.4689, 106.6223],
  'ha tinh': [18.3383, 105.9057],
  vinh: [18.6796, 105.6813],
  'thanh hoa': [19.8067, 105.7852],
  // Hà Nội
  'hoan kiem': [21.0285, 105.8542],
  'hai ba trung': [21.0085, 105.8562],
  'dong da': [21.0153, 105.8276],
  'ba dinh': [21.0352, 105.814],
  'cau giay': [21.0362, 105.7906],
  'thanh xuan': [20.9967, 105.8067],
  'ha dong': [20.9718, 105.7767],
  'tay ho': [21.0695, 105.8178],
  'long bien': [21.0457, 105.893],
  'gia lam': [21.0061, 105.9461],
  // TP.HCM
  'quan 1': [10.7769, 106.7009],
  'binh thanh': [10.8038, 106.7077],
  'thu duc': [10.8494, 106.7537],
  'tan binh': [10.8015, 106.6526],
  'go vap': [10.8387, 106.6653],
};

const DISTRICT_STORE_RULES = [
  // Thành phố Huế
  { prov: ['hue'], dist: ['phu xuan', 'phong dien', 'quang dien', 'huong tra', 'a luoi'], ward: ['kim long', 'huong long', 'tay loc', 'thuan hoa'], storeName: 'WinMart+ 156 Nguyễn Trãi', storeAddress: 'Số 156 Nguyễn Trãi, Q. Phú Xuân, Thành phố Huế', storeLat: 16.4754, storeLng: 107.5718, distanceKm: 3 },
  { prov: ['hue'], dist: ['phu xuan'], ward: ['dong ba', 'gia hoi', 'phu binh', 'mai thuc loan'], storeName: 'WinMart+ 27 Mai Thúc Loan', storeAddress: 'Số 27 Mai Thúc Loan, P. Phú Xuân, Q. Phú Xuân, Thành phố Huế', storeLat: 16.4731, storeLng: 107.5833, distanceKm: 2 },
  { prov: ['hue'], dist: ['phu xuan'], ward: [], storeName: 'WinMart+ 226 Đinh Tiên Hoàng', storeAddress: 'Số 226 Đinh Tiên Hoàng, Q. Phú Xuân, Thành phố Huế', storeLat: 16.4742, storeLng: 107.5811, distanceKm: 3 },
  { prov: ['hue'], dist: ['thuan hoa'], ward: ['an cuu', 'truong an', 'thuy xuan', 'an tay'], storeName: 'WinMart+ 47 Hồ Đắc Di', storeAddress: 'Số 47 Hồ Đắc Di, P. An Cựu, Q. Thuận Hóa, Thành phố Huế', storeLat: 16.4508, storeLng: 107.5994, distanceKm: 2 },
  { prov: ['hue'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Huế', storeAddress: 'Tầng hầm TTTM Vincom Plaza Huế, Số 50A Hùng Vương, Q. Thuận Hóa, Thành phố Huế', storeLat: 16.4637, storeLng: 107.5955, distanceKm: 3 },

  // Gia Lai & Tây Nguyên
  { prov: ['gia lai'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Pleiku', storeAddress: 'Tầng 2, TTTM Vincom Plaza Pleiku, 53 Quang Trung, P. Hội Thương, TP. Pleiku, Gia Lai', storeLat: 13.9792, storeLng: 108.0072, distanceKm: 3 },
  { prov: ['dak lak'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Buôn Ma Thuột', storeAddress: 'Tầng 2, TTTM Vincom Plaza, 78 Lý Thường Kiệt, P. Thắng Lợi, TP. Buôn Ma Thuột, Đắk Lắk', storeLat: 12.6819, storeLng: 108.0424, distanceKm: 4 },
  { prov: ['kon tum'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Kon Tum', storeAddress: 'Tầng 2, TTTM Vincom Plaza, 02 Phan Đình Phùng, P. Quyết Thắng, TP. Kon Tum, Kon Tum', storeLat: 14.3545, storeLng: 108.0076, distanceKm: 4 },
  { prov: ['dak nong'], dist: [], ward: [], storeName: 'WinMart+ Gia Nghĩa', storeAddress: 'Đường 23 Tháng 3, P. Nghĩa Thành, TP. Gia Nghĩa, Đắk Nông', storeLat: 12.0042, storeLng: 107.6907, distanceKm: 5 },
  { prov: ['lam dong'], dist: ['da lat', 'lac duong', 'don duong', 'duc trong'], ward: [], storeName: 'WinMart+ Đà Lạt', storeAddress: 'Khu Hòa Bình, Phường 1, TP. Đà Lạt, Lâm Đồng', storeLat: 11.9404, storeLng: 108.4583, distanceKm: 4 },
  { prov: ['lam dong'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Bảo Lộc', storeAddress: 'Tầng 2, TTTM Vincom Plaza Bảo Lộc, 83 Lê Hồng Phong, Phường 1, TP. Bảo Lộc, Lâm Đồng', storeLat: 11.5479, storeLng: 107.8077, distanceKm: 5 },

  // Hà Nội
  { prov: ['ha noi'], dist: ['thanh xuan', 'ha dong', 'chuong my'], ward: [], storeName: 'WinMart Royal City', storeAddress: 'Tầng hầm B2, TTTM Vincom Mega Mall Royal City, 72A Nguyễn Trãi, Q. Thanh Xuân, TP. Hà Nội', storeLat: 21.0031, storeLng: 105.8152, distanceKm: 3 },
  { prov: ['ha noi'], dist: ['cau giay', 'nam tu liem', 'bac tu liem'], ward: [], storeName: 'WinMart Trần Duy Hưng', storeAddress: 'TTTM Vincom Center Trần Duy Hưng, 119 Trần Duy Hưng, Q. Cầu Giấy, TP. Hà Nội', storeLat: 21.0067, storeLng: 105.7958, distanceKm: 3 },
  { prov: ['ha noi'], dist: ['ba dinh', 'tay ho'], ward: [], storeName: 'WinMart Metropolis', storeAddress: 'TTTM Vincom Center Metropolis, 29 Liễu Giai, Q. Ba Đình, TP. Hà Nội', storeLat: 21.0319, storeLng: 105.8141, distanceKm: 3 },
  { prov: ['ha noi'], dist: ['dong da', 'thanh tri'], ward: [], storeName: 'WinMart Phạm Ngọc Thạch', storeAddress: 'TTTM Vincom Center, Số 02 Phạm Ngọc Thạch, Q. Đống Đa, TP. Hà Nội', storeLat: 21.0063, storeLng: 105.8315, distanceKm: 3 },
  { prov: ['ha noi'], dist: ['gia lam', 'long bien', 'dong anh'], ward: [], storeName: 'WinMart Ocean Park', storeAddress: 'TTTM Vincom Mega Mall Ocean Park, Xã Đa Tốn, H. Gia Lâm, TP. Hà Nội', storeLat: 20.9949, storeLng: 105.9465, distanceKm: 5 },
  { prov: ['ha noi'], dist: ['hai ba trung', 'hoan kiem', 'hoang mai'], ward: ['vinh tuy', 'minh khai', 'mai dong'], storeName: 'WinMart Times City', storeAddress: 'Tầng hầm B1, TTTM Vincom Mega Mall Times City, 458 Minh Khai, Q. Hai Bà Trưng, TP. Hà Nội', storeLat: 20.9949, storeLng: 105.8686, distanceKm: 3 },
  { prov: ['ha noi'], dist: [], ward: [], storeName: 'WinMart Vincom Center Bà Triệu', storeAddress: 'Tầng 1, TTTM Vincom Center, 191 Bà Triệu, P. Lê Đại Hành, Q. Hai Bà Trưng, TP. Hà Nội', storeLat: 21.0117, storeLng: 105.8492, distanceKm: 3 },

  // TP. Hồ Chí Minh
  { prov: ['ho chi minh'], dist: ['binh thanh', 'phu nhuan'], ward: [], storeName: 'WinMart Landmark 81', storeAddress: 'Tầng hầm TTTM Vincom Center Landmark 81, 720A Điện Biên Phủ, P. 22, Q. Bình Thạnh, TP. Hồ Chí Minh', storeLat: 10.795, storeLng: 106.7218, distanceKm: 3 },
  { prov: ['ho chi minh'], dist: ['thu duc', 'quan 2', 'quan 9'], ward: ['thao dien', 'an phu'], storeName: 'WinMart Thảo Điền', storeAddress: 'TTTM Vincom Mega Mall Thảo Điền, 161 Xa lộ Hà Nội, P. Thảo Điền, TP. Thủ Đức, TP. Hồ Chí Minh', storeLat: 10.8021, storeLng: 106.741, distanceKm: 3 },
  { prov: ['ho chi minh'], dist: ['thu duc', 'quan 2', 'quan 9'], ward: [], storeName: 'WinMart Lê Văn Việt', storeAddress: 'TTTM Vincom Plaza, 50A Lê Văn Việt, P. Hiệp Phú, TP. Thủ Đức, TP. Hồ Chí Minh', storeLat: 10.8449, storeLng: 106.7745, distanceKm: 4 },
  { prov: ['ho chi minh'], dist: ['tan binh', 'tan phu', 'binh tan'], ward: [], storeName: 'WinMart Cộng Hòa', storeAddress: 'TTTM Vincom Plaza, 15-17 Cộng Hòa, P. 4, Q. Tân Bình, TP. Hồ Chí Minh', storeLat: 10.8012, storeLng: 106.6562, distanceKm: 4 },
  { prov: ['ho chi minh'], dist: ['go vap', 'quan 12'], ward: [], storeName: 'WinMart Phan Văn Trị', storeAddress: 'TTTM Vincom Plaza, 12 Phan Văn Trị, P. 7, Q. Gò Vấp, TP. Hồ Chí Minh', storeLat: 10.8277, storeLng: 106.6889, distanceKm: 4 },
  { prov: ['ho chi minh'], dist: [], ward: [], storeName: 'WinMart Đồng Khởi', storeAddress: 'Tầng hầm TTTM Vincom Center, 72 Lê Thánh Tôn, P. Bến Nghé, Quận 1, TP. Hồ Chí Minh', storeLat: 10.7782, storeLng: 106.7019, distanceKm: 3 },

  // Đà Nẵng & Duyên hải miền Trung
  { prov: ['da nang'], dist: ['son tra', 'ngu hanh son'], ward: [], storeName: 'WinMart Vincom Plaza Ngô Quyền', storeAddress: 'TTTM Vincom Plaza, 910A Ngô Quyền, P. An Hải Bắc, Q. Sơn Trà, TP. Đà Nẵng', storeLat: 16.0715, storeLng: 108.2321, distanceKm: 3 },
  { prov: ['da nang'], dist: ['hai chau'], ward: ['hoa thuan'], storeName: 'WinMart+ 445 Trưng Nữ Vương', storeAddress: 'Số 445 Trưng Nữ Vương, P. Hòa Thuận Tây, Q. Hải Châu, TP. Đà Nẵng', storeLat: 16.0508, storeLng: 108.2102, distanceKm: 2 },
  { prov: ['da nang'], dist: [], ward: [], storeName: 'WinMart+ 357 Ông Ích Khiêm', storeAddress: 'Số 357 Ông Ích Khiêm, P. Hải Châu II, Q. Hải Châu, TP. Đà Nẵng', storeLat: 16.0694, storeLng: 108.2156, distanceKm: 3 },
  { prov: ['quang nam'], dist: [], ward: [], storeName: 'WinMart+ Tam Kỳ', storeAddress: 'Số 102 Hùng Vương, P. An Mỹ, TP. Tam Kỳ, Quảng Nam', storeLat: 15.5647, storeLng: 108.481, distanceKm: 4 },
  { prov: ['quang ngai'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Quảng Ngãi', storeAddress: 'Tầng 2, TTTM Vincom Plaza, 26 Lê Thánh Tôn, P. Nghĩa Chánh, TP. Quảng Ngãi, Quảng Ngãi', storeLat: 15.118, storeLng: 108.8047, distanceKm: 4 },
  { prov: ['binh dinh'], dist: [], ward: [], storeName: 'WinMart Quy Nhơn', storeAddress: 'Tầng 2, TTTM An Phú Thịnh / 52A Tăng Bạt Hổ, TP. Quy Nhơn, Bình Định', storeLat: 13.7597, storeLng: 109.2189, distanceKm: 4 },
  { prov: ['phu yen'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Tuy Hòa', storeAddress: 'Ngã tư Hùng Vương – Trần Phú, P. 7, TP. Tuy Hòa, Phú Yên', storeLat: 13.0955, storeLng: 109.3209, distanceKm: 4 },
  { prov: ['khanh hoa'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Trần Phú', storeAddress: 'Tầng 2, TTTM Vincom Plaza, 78-80 Trần Phú, P. Lộc Thọ, TP. Nha Trang, Khánh Hòa', storeLat: 12.2388, storeLng: 109.1967, distanceKm: 4 },
  { prov: ['ninh thuan'], dist: [], ward: [], storeName: 'WinMart+ Phan Rang', storeAddress: 'Đường 16 Tháng 4, P. Mỹ Bình, TP. Phan Rang - Tháp Chàm, Ninh Thuận', storeLat: 11.5715, storeLng: 108.9935, distanceKm: 4 },
  { prov: ['binh thuan'], dist: [], ward: [], storeName: 'WinMart+ Phan Thiết', storeAddress: 'Đường Thủ Khoa Huân, P. Phú Thủy, TP. Phan Thiết, Bình Thuận', storeLat: 10.9289, storeLng: 108.1021, distanceKm: 4 },
  { prov: ['quang tri'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Đông Hà', storeAddress: 'TTTM Vincom Plaza, 252 Hùng Vương, P. Đông Lễ, TP. Đông Hà, Quảng Trị', storeLat: 16.8094, storeLng: 107.1003, distanceKm: 4 },
  { prov: ['quang binh'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Đồng Hới', storeAddress: 'Đường Quách Xuân Kỳ, P. Hải Thịnh, TP. Đồng Hới, Quảng Bình', storeLat: 17.4689, storeLng: 106.6223, distanceKm: 4 },
  { prov: ['ha tinh'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Hà Tĩnh', storeAddress: 'Ngã tư Hà Huy Tập – Hàm Nghi, TP. Hà Tĩnh, Hà Tĩnh', storeLat: 18.3383, storeLng: 105.9057, distanceKm: 4 },
  { prov: ['nghe an'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Vinh', storeAddress: 'TTTM Vincom Plaza Vinh, Đ. Quang Trung, P. Thành Vinh, TP. Vinh, Nghệ An', storeLat: 18.6796, storeLng: 105.6813, distanceKm: 4 },
  { prov: ['thanh hoa'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Thanh Hóa', storeAddress: 'TTTM Vincom Plaza, 27 Trần Phú, P. Hạc Thành, TP. Thanh Hóa, Thanh Hóa', storeLat: 19.8067, storeLng: 105.7852, distanceKm: 4 },

  // Miền Bắc
  { prov: ['hai phong'], dist: ['hong bang', 'an duong'], ward: [], storeName: 'WinMart Vincom Plaza Imperia Hải Phòng', storeAddress: 'TTTM Vincom Plaza Imperia, Đ. Bạch Đằng, P. Thượng Lý, Q. Hồng Bàng, TP. Hải Phòng', storeLat: 20.8651, storeLng: 106.6632, distanceKm: 4 },
  { prov: ['hai phong'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Lê Thánh Tôn', storeAddress: 'Số 1 Lê Thánh Tôn, P. Máy Tơ, Q. Ngô Quyền, TP. Hải Phòng', storeLat: 20.8588, storeLng: 106.6881, distanceKm: 3 },
  { prov: ['quang ninh'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Hạ Long', storeAddress: 'Tầng 2, TTTM Vincom Plaza Hạ Long, Khu Cột Đồng Hồ, P. Bạch Đằng, TP. Hạ Long, Quảng Ninh', storeLat: 20.9522, storeLng: 107.0792, distanceKm: 4 },
  { prov: ['bac ninh'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Bắc Ninh', storeAddress: 'TTTM Vincom Plaza Bắc Ninh, Ngã 6 Lý Thái Tổ, P. Suối Hoa, TP. Bắc Ninh, Bắc Ninh', storeLat: 21.1782, storeLng: 106.0681, distanceKm: 4 },
  { prov: ['thai nguyen'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Thái Nguyên', storeAddress: 'TTTM Vincom Plaza, 286 Lương Ngọc Quyến, P. Quang Trung, TP. Thái Nguyên, Thái Nguyên', storeLat: 21.5881, storeLng: 105.8396, distanceKm: 4 },
  { prov: ['phu tho'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Việt Trì', storeAddress: 'Đường Hùng Vương, P. Tiên Cát, TP. Việt Trì, Phú Thọ', storeLat: 21.3099, storeLng: 105.4158, distanceKm: 4 },
  { prov: ['bac giang'], dist: [], ward: [], storeName: 'WinMart+ Bắc Giang', storeAddress: 'Quảng trường 3/2, P. Hoàng Văn Thụ, TP. Bắc Giang, Bắc Giang', storeLat: 21.2731, storeLng: 106.1946, distanceKm: 4 },
  { prov: ['hai duong'], dist: [], ward: [], storeName: 'WinMart+ Hải Dương', storeAddress: 'Đại lộ Hồ Chí Minh, P. Trần Phú, TP. Hải Dương, Hải Dương', storeLat: 20.9373, storeLng: 106.3146, distanceKm: 4 },
  { prov: ['nam dinh'], dist: [], ward: [], storeName: 'WinMart+ Nam Định', storeAddress: 'Đường Trần Hưng Đạo, P. Bà Triệu, TP. Nam Định, Nam Định', storeLat: 20.4388, storeLng: 106.1621, distanceKm: 4 },
  { prov: ['ninh binh'], dist: [], ward: [], storeName: 'WinMart+ Ninh Bình', storeAddress: 'Đường Trần Hưng Đạo, P. Đông Thành, TP. Ninh Bình, Ninh Bình', storeLat: 20.2506, storeLng: 105.9745, distanceKm: 4 },
  { prov: ['lao cai'], dist: [], ward: [], storeName: 'WinMart+ Lào Cai', storeAddress: 'Đại lộ Trần Hưng Đạo, P. Kim Tân, TP. Lào Cai, Lào Cai', storeLat: 22.4809, storeLng: 103.9755, distanceKm: 4 },
  { prov: ['lang son'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Lạng Sơn', storeAddress: 'Đường Hùng Vương, P. Chi Lăng, TP. Lạng Sơn, Lạng Sơn', storeLat: 21.8482, storeLng: 106.7615, distanceKm: 4 },

  // Miền Nam
  { prov: ['can tho'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Xuân Khánh', storeAddress: 'TTTM Vincom Plaza Xuân Khánh, 209 Đường Hùng Vương, P. Thới Bình, Q. Ninh Kiều, TP. Cần Thơ', storeLat: 10.0299, storeLng: 105.7745, distanceKm: 4 },
  { prov: ['binh duong'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Dĩ An', storeAddress: 'Tầng 2, TTTM Vincom Plaza Dĩ An, Đ. Nguyễn Thị Minh Khai, P. Tân Đông Hiệp, TP. Dĩ An, Bình Dương', storeLat: 10.9163, storeLng: 106.7746, distanceKm: 5 },
  { prov: ['dong nai'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Biên Hòa', storeAddress: 'TTTM Vincom Plaza Biên Hòa, 1096 Phạm Văn Thuận, P. Tam Hiệp, TP. Biên Hòa, Đồng Nai', storeLat: 10.9574, storeLng: 106.8427, distanceKm: 4 },
  { prov: ['vung tau'], dist: [], ward: [], storeName: 'WinMart+ Vũng Tàu', storeAddress: 'Số 15 Lê Hồng Phong, Phường 7, TP. Vũng Tàu, Bà Rịa - Vũng Tàu', storeLat: 10.3547, storeLng: 107.0843, distanceKm: 4 },
  { prov: ['tay ninh'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Tây Ninh', storeAddress: 'Đường 30/4, Phường 3, TP. Tây Ninh, Tây Ninh', storeLat: 11.3108, storeLng: 106.0983, distanceKm: 4 },
  { prov: ['long an'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Tân An', storeAddress: 'Ngã tư Hùng Vương – Mai Thị Tốt, Phường 2, TP. Tân An, Long An', storeLat: 10.5359, storeLng: 106.4052, distanceKm: 4 },
  { prov: ['tien giang'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Mỹ Tho', storeAddress: 'Số 1A Hùng Vương, Phường 1, TP. Mỹ Tho, Tiền Giang', storeLat: 10.3556, storeLng: 106.3621, distanceKm: 4 },
  { prov: ['ben tre'], dist: [], ward: [], storeName: 'WinMart+ Bến Tre', storeAddress: 'Đại lộ Đồng Khởi, P. Phú Khương, TP. Bến Tre, Bến Tre', storeLat: 10.2433, storeLng: 106.3756, distanceKm: 4 },
  { prov: ['vinh long'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Vĩnh Long', storeAddress: 'Số 55 Phạm Thái Bường, Phường 4, TP. Vĩnh Long, Vĩnh Long', storeLat: 10.2541, storeLng: 105.9722, distanceKm: 4 },
  { prov: ['dong thap'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Cao Lãnh', storeAddress: 'Số 02 Đường 30/4, Phường 1, TP. Cao Lãnh, Đồng Tháp', storeLat: 10.4561, storeLng: 105.6327, distanceKm: 4 },
  { prov: ['an giang'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Long Xuyên', storeAddress: 'Số 1242 Trần Hưng Đạo, P. Mỹ Bình, TP. Long Xuyên, An Giang', storeLat: 10.3864, storeLng: 105.4352, distanceKm: 4 },
  { prov: ['kien giang'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Rạch Giá', storeAddress: 'Lô A12 Cô Bắc, P. Vĩnh Bảo, TP. Rạch Giá, Kiên Giang', storeLat: 10.0125, storeLng: 105.0809, distanceKm: 4 },
  { prov: ['ca mau'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Cà Mau', storeAddress: 'Đường Lê Duẩn, Phường 1, TP. Cà Mau, Cà Mau', storeLat: 9.1768, storeLng: 105.1524, distanceKm: 4 },
  { prov: ['bac lieu'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Bạc Liêu', storeAddress: 'Đường Trần Phú, Phường 3, TP. Bạc Liêu, Bạc Liêu', storeLat: 9.2941, storeLng: 105.7278, distanceKm: 4 },
  { prov: ['soc trang'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Sóc Trăng', storeAddress: 'Số 22 Trần Hưng Đạo, Phường 2, TP. Sóc Trăng, Sóc Trăng', storeLat: 9.6025, storeLng: 105.9739, distanceKm: 4 },
  { prov: ['tra vinh'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Trà Vinh', storeAddress: 'Số 24 Nguyễn Thị Minh Khai, Phường 2, TP. Trà Vinh, Trà Vinh', storeLat: 9.9347, storeLng: 106.3452, distanceKm: 4 },
  { prov: ['hau giang'], dist: [], ward: [], storeName: 'WinMart Vincom Plaza Vị Thanh', storeAddress: 'Đường 3 Tháng 2, Phường 5, TP. Vị Thanh, Hậu Giang', storeLat: 9.7845, storeLng: 105.4701, distanceKm: 4 },
  { prov: ['binh phuoc'], dist: [], ward: [], storeName: 'WinMart+ Đồng Xoài', storeAddress: 'Quốc lộ 14, P. Tân Bình, TP. Đồng Xoài, Bình Phước', storeLat: 11.5349, storeLng: 106.8981, distanceKm: 4 },
];

const lookupDistrictCoords = (districtName = '') => {
  const dNorm = foldVn(districtName).replace(/^(huyen|quan|thi xa|thanh pho)\s+/i, '');
  if (!dNorm) return null;
  if (DISTRICT_COORDS[dNorm]) return DISTRICT_COORDS[dNorm];
  for (const [key, coords] of Object.entries(DISTRICT_COORDS)) {
    if (dNorm.includes(key) || key.includes(dNorm)) return coords;
  }
  return null;
};

const ALL_UNIQUE_STORES = (() => {
  const seen = new Set();
  const out = [];
  const resolveProvLabel = (keys = []) => {
    const k = (keys[0] || '').toLowerCase();
    if (k === 'hue') return 'Thành phố Huế';
    if (k === 'ha noi') return 'Thành phố Hà Nội';
    if (k === 'ho chi minh') return 'Thành phố Hồ Chí Minh';
    if (k === 'da nang') return 'Thành phố Đà Nẵng';
    if (k === 'gia lai') return 'Tỉnh Gia Lai';
    return '';
  };
  DISTRICT_STORE_RULES.forEach((r) => {
    if (!r.storeLat || !r.storeLng) return;
    if (seen.has(r.storeName)) return;
    seen.add(r.storeName);
    out.push({
      storeName: r.storeName,
      storeAddress: r.storeAddress,
      storePhone: '0247 1066866',
      storeLat: r.storeLat,
      storeLng: r.storeLng,
      provinceHint: resolveProvLabel(r.prov),
      provKeys: r.prov || [],
    });
  });
  Object.entries(AREA_DIRECTORY).forEach(([provName, dists]) => {
    Object.values(dists).forEach((wards) => {
      Object.values(wards).forEach((info) => {
        if (!info.storeLat || !info.storeLng || seen.has(info.storeName)) return;
        seen.add(info.storeName);
        out.push({
          storeName: info.storeName,
          storeAddress: info.storeAddress,
          storePhone: info.storePhone || '0247 1066866',
          storeLat: info.storeLat,
          storeLng: info.storeLng,
          provinceHint: provName,
          provKeys: [foldVn(provName)],
        });
      });
    });
  });
  return out;
})();

const findClosestAreaEntryByCoords = (lat, lng) => {
  let best = null;
  let bestDist = Infinity;
  Object.entries(AREA_DIRECTORY).forEach(([provName, dists]) => {
    Object.entries(dists).forEach(([distName, wards]) => {
      Object.entries(wards).forEach(([wardName, info]) => {
        const refLat = info.destLat ?? info.storeLat;
        const refLng = info.destLng ?? info.storeLng;
        if (!Number.isFinite(refLat) || !Number.isFinite(refLng)) return;
        const d = haversineKm(lat, lng, refLat, refLng);
        if (d < bestDist) {
          bestDist = d;
          best = { province: provName, district: distName, ward: wardName };
        }
      });
    });
  });
  return bestDist <= 35 ? best : null;
};

export const estimateGrabEtaMinutes = (distanceKm = 2, tierId = 'GRAB_EXPRESS_SUPER') => {
  const km = Math.max(1, Number(distanceKm) || 2);
  if (tierId === 'GRAB_EXPRESS_SUPER') return Math.max(12, Math.min(45, Math.round(km * 3.4 + 8)));
  if (tierId === 'GRAB_EXPRESS_SAVER') return Math.max(25, Math.min(90, Math.round(km * 5 + 22)));
  return Math.max(45, Math.min(180, Math.round(km * 6 + 40)));
};

export const findNearestStoreByCoords = (lat, lng) => {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  let best = ALL_UNIQUE_STORES[0];
  let bestKm = Infinity;
  ALL_UNIQUE_STORES.forEach((st) => {
    const km = calcRoadDistanceKm(st.storeLat, st.storeLng, lat, lng, 1);
    if (km < bestKm) {
      bestKm = km;
      best = st;
    }
  });
  const areaMatch = findClosestAreaEntryByCoords(lat, lng);
  return {
    ...best,
    province: areaMatch?.province || best.provinceHint || '',
    district: areaMatch?.district || '',
    ward: areaMatch?.ward || '',
    destLat: lat,
    destLng: lng,
    distanceKm: bestKm,
    etaMinutes: estimateGrabEtaMinutes(bestKm),
    isInterDistrict: bestKm > 15,
  };
};

export const findNearestStoresRanked = ({
  lat,
  lng,
  province = '',
  district = '',
  ward = '',
  limit = 3,
} = {}) => {
  let targetLat = Number.isFinite(lat) ? lat : null;
  let targetLng = Number.isFinite(lng) ? lng : null;
  const resolved = province ? resolveStoreByArea(province, district, ward) : null;
  if (targetLat === null || targetLng === null) {
    if (resolved && Number.isFinite(resolved.destLat) && Number.isFinite(resolved.destLng)) {
      targetLat = resolved.destLat;
      targetLng = resolved.destLng;
    } else if (resolved && Number.isFinite(resolved.storeLat) && Number.isFinite(resolved.storeLng)) {
      targetLat = resolved.storeLat;
      targetLng = resolved.storeLng;
    }
  }
  if (targetLat === null || targetLng === null) {
    return resolved ? [{ ...resolved, etaMinutes: estimateGrabEtaMinutes(resolved.distanceKm), isNearest: true }] : [];
  }

  const pNorm = foldVn(province);
  const scored = ALL_UNIQUE_STORES.map((st) => {
    const km = calcRoadDistanceKm(st.storeLat, st.storeLng, targetLat, targetLng, 1);
    const sameProv = pNorm && st.provKeys.some((pk) => pNorm.includes(pk) || pk.includes(pNorm));
    return {
      ...st,
      province: province || st.provinceHint || '',
      district,
      ward,
      destLat: targetLat,
      destLng: targetLng,
      distanceKm: km,
      etaMinutes: estimateGrabEtaMinutes(km),
      isInterDistrict: km > 15,
      _sortWeight: sameProv ? km : km + 500,
    };
  }).sort((a, b) => a._sortWeight - b._sortWeight || a.distanceKm - b.distanceKm);

  const list = scored.slice(0, Math.max(1, limit)).map((s, idx) => ({
    ...s,
    isNearest: idx === 0,
  }));
  // Nếu địa bàn chưa có chi nhánh chi tiết trong list tỉnh khác, ưu tiên resolved ở top
  if (resolved && list.length > 0 && pNorm && !ALL_UNIQUE_STORES.some((st) => st.provKeys.some((pk) => pNorm.includes(pk)))) {
    return [{ ...resolved, etaMinutes: estimateGrabEtaMinutes(resolved.distanceKm), isNearest: true }];
  }
  return list;
};

export const buildGoogleMapsUrls = ({
  storeName = '',
  storeAddress = '',
  storeLat,
  storeLng,
  destAddress = '',
  destLat,
  destLng,
} = {}) => {
  const origin =
    Number.isFinite(storeLat) && Number.isFinite(storeLng)
      ? `${storeLat},${storeLng}`
      : `${storeName}, ${storeAddress}`.replace(/^,\s*|,\s*$/g, '').trim();
  const destination =
    destAddress && destAddress.trim()
      ? destAddress.trim()
      : Number.isFinite(destLat) && Number.isFinite(destLng)
      ? `${destLat},${destLng}`
      : origin;

  const qOrigin = encodeURIComponent(origin);
  const qDest = encodeURIComponent(destination);
  const qStore = encodeURIComponent(`${storeName}, ${storeAddress}`.trim());

  return {
    embedRouteUrl: `https://maps.google.com/maps?saddr=${qOrigin}&daddr=${qDest}&output=embed`,
    embedStoreUrl: `https://maps.google.com/maps?q=${qStore}&z=14&output=embed`,
    directionsUrl: `https://www.google.com/maps/dir/?api=1&origin=${qOrigin}&destination=${qDest}&travelmode=driving`,
    storeMapUrl: `https://www.google.com/maps/search/?api=1&query=${qStore}`,
  };
};

export const calculateWinmartShippingFee = ({
  subtotalAfterDiscounts = 0,
  distanceKm = 2,
  itemCount = 0,
} = {}) => {
  if (!itemCount || itemCount <= 0) {
    return { fee: 0, tierLabel: 'Giỏ hàng trống', isInterDistrict: false };
  }
  const km = Math.max(1, Number(distanceKm) || 2);
  const sub = Math.max(0, Number(subtotalAfterDiscounts) || 0);

  if (km <= 5) {
    return {
      fee: sub >= 300000 ? 0 : 25000,
      tierLabel: sub >= 300000 ? `Miễn phí nội thành (${km}km ≤ 5km)` : `Nội thành ${km}km (≤ 5km)`,
      isInterDistrict: false,
    };
  }
  if (km <= 15) {
    const extraKmCost = (km - 5) * 5000;
    const raw = (sub >= 300000 ? 0 : 25000) + extraKmCost;
    const capped = sub >= 300000 ? Math.min(45000, raw) : Math.min(55000, raw);
    return {
      fee: capped,
      tierLabel: `Lân cận ${km}km (5–15km)`,
      isInterDistrict: false,
    };
  }
  // Liên huyện / tuyến xa (> 15km, VD TP. Pleiku -> H. Mang Yang)
  return {
    fee: sub >= 300000 ? 15000 : 35000,
    tierLabel: sub >= 300000 ? `Liên huyện ${km}km (Hỗ trợ cước đơn ≥ 300k)` : `Giao liên huyện (${km}km)`,
    isInterDistrict: true,
  };
};

export const resolveStoreByArea = (province, district, ward) => {
  const exact = AREA_DIRECTORY[province]?.[district]?.[ward];
  if (exact) {
    return {
      ...exact,
      isInterDistrict: exact.distanceKm > 15,
    };
  }

  const pNorm = foldVn(province);
  const dNorm = foldVn(district);
  const wNorm = foldVn(ward);
  const distCoords = lookupDistrictCoords(district);

  for (const rule of DISTRICT_STORE_RULES) {
    if (!rule.prov.some((pk) => pNorm.includes(pk))) continue;
    const distMatch = rule.dist.length === 0 || rule.dist.some((dk) => dNorm.includes(dk));
    if (!distMatch) continue;
    const wardMatch = rule.ward.length === 0 || rule.ward.some((wk) => wNorm.includes(wk));
    if (!wardMatch) continue;

    let computedKm = rule.distanceKm;
    let destLat = rule.storeLat;
    let destLng = rule.storeLng;
    if (distCoords && rule.storeLat && rule.storeLng) {
      destLat = distCoords[0];
      destLng = distCoords[1];
      computedKm = calcRoadDistanceKm(rule.storeLat, rule.storeLng, destLat, destLng, rule.distanceKm);
    } else if (/huyen|thi xa/i.test(dNorm)) {
      computedKm = Math.max(rule.distanceKm, 18);
    }

    return {
      storeName: rule.storeName,
      storeAddress: rule.storeAddress,
      storePhone: '0247 1066866',
      storeLat: rule.storeLat,
      storeLng: rule.storeLng,
      destLat,
      destLng,
      distanceKm: computedKm,
      isInterDistrict: computedKm > 15,
    };
  }

  // Fallback cuối cùng: nếu không khớp rule tỉnh nào, chọn hub gần nhất theo vùng miền
  if (/(nam|tau|ninh|an|giang|tre|long|thap|mau|lieu|trang|vinh|phuoc|duong|nai|tho|minh)/i.test(pNorm)) {
    return {
      storeName: 'WinMart Đồng Khởi',
      storeAddress: 'Tầng hầm TTTM Vincom Center, 72 Lê Thánh Tôn, P. Bến Nghé, Quận 1, TP. Hồ Chí Minh',
      storePhone: '0247 1066866',
      storeLat: 10.7782,
      storeLng: 106.7019,
      destLat: distCoords?.[0] ?? 10.7782,
      destLng: distCoords?.[1] ?? 106.7019,
      distanceKm: distCoords ? calcRoadDistanceKm(10.7782, 106.7019, distCoords[0], distCoords[1], 6) : 12,
      isInterDistrict: true,
    };
  }
  if (/(trung|hue|nang|nam|ngai|dinh|yen|hoa|tri|binh|tinh|lak|lai|tum|nong|thuan)/i.test(pNorm)) {
    return {
      storeName: 'WinMart Vincom Plaza Đà Nẵng',
      storeAddress: 'TTTM Vincom Plaza, 910A Ngô Quyền, P. An Hải Bắc, Q. Sơn Trà, TP. Đà Nẵng',
      storePhone: '0247 1066866',
      storeLat: 16.0715,
      storeLng: 108.2321,
      destLat: distCoords?.[0] ?? 16.0715,
      destLng: distCoords?.[1] ?? 108.2321,
      distanceKm: distCoords ? calcRoadDistanceKm(16.0715, 108.2321, distCoords[0], distCoords[1], 6) : 12,
      isInterDistrict: true,
    };
  }

  return {
    storeName: 'WinMart Vincom Center Bà Triệu',
    storeAddress: 'Tầng 1, TTTM Vincom Center, 191 Bà Triệu, P. Lê Đại Hành, Q. Hai Bà Trưng, TP. Hà Nội',
    storePhone: '0247 1066866',
    storeLat: 21.0117,
    storeLng: 105.8492,
    destLat: distCoords?.[0] ?? 21.0117,
    destLng: distCoords?.[1] ?? 105.8492,
    distanceKm: distCoords ? calcRoadDistanceKm(21.0117, 105.8492, distCoords[0], distCoords[1], 6) : 10,
    isInterDistrict: Boolean(distCoords),
  };
};

/* =========================================================
 * TÍCH HỢP GIAO HÀNG GRABEXPRESS & THEO DÕI REALTIME
 * ========================================================= */
export const GRAB_DELIVERY_TIERS = [
  {
    id: 'GRAB_EXPRESS_SUPER',
    name: 'GrabExpress Siêu Tốc',
    carrier: 'GrabExpress Siêu Tốc (WinMart x Grab)',
    etaText: '15–30 phút',
    badge: 'Ưu tiên nhanh nhất',
    description: 'Tài xế GrabBike đến lấy hàng ngay tại siêu thị WinMart gần nhất & giao thẳng tận tay.',
    extraFee: 10000,
  },
  {
    id: 'GRAB_EXPRESS_SAVER',
    name: 'GrabExpress Tiết Kiệm',
    carrier: 'GrabExpress Tiết Kiệm',
    etaText: '45–90 phút',
    badge: 'Phổ biến · Freeship ≥ 300k',
    description: 'Ghép tuyến GrabExpress tối ưu chi phí; miễn phí nội thành ≤ 5km cho đơn từ 300.000đ.',
    extraFee: 0,
  },
  {
    id: 'WINMART_EXPRESS',
    name: 'WinMart Giao Theo Khung Giờ',
    carrier: 'WinMart Express (Hẹn giờ)',
    etaText: 'Khung 2–4 giờ',
    badge: 'Chọn khung giờ linh hoạt',
    description: 'Đội giao nhận WinMart / Grab đối tác giao đúng khung giờ bạn chọn.',
    extraFee: 0,
  },
];

export const GRAB_DELIVERY_STAGES = [
  { id: 0, label: 'Đang tìm tài xế Grab', sub: 'Hệ thống đang kết nối tài xế GrabBike gần siêu thị WinMart nhất' },
  { id: 1, label: 'Tài xế đang đến siêu thị', sub: 'Tài xế Grab đang di chuyển tới quầy lấy hàng WinMart Click & Get' },
  { id: 2, label: 'Đã nhận hàng & đang giao', sub: 'Hàng tươi sống bảo quản túi giữ nhiệt Grab x WinMart đang trên đường tới bạn' },
  { id: 3, label: 'Tài xế sắp đến nơi', sub: 'Còn khoảng 300m nữa tài xế sẽ tới điểm giao hàng — chuẩn bị nhận hàng' },
  { id: 4, label: 'Giao hàng thành công', sub: 'Đơn hàng đã bàn giao tận tay thành công qua GrabExpress' },
];

export const calculateGrabShippingFee = ({
  subtotalAfterDiscounts = 0,
  distanceKm = 2,
  itemCount = 0,
  tierId = 'GRAB_EXPRESS_SAVER',
} = {}) => {
  const base = calculateWinmartShippingFee({ subtotalAfterDiscounts, distanceKm, itemCount });
  if (!itemCount || itemCount <= 0) return base;
  const tier = GRAB_DELIVERY_TIERS.find((t) => t.id === tierId) || GRAB_DELIVERY_TIERS[1];
  const extra = Number(tier.extraFee || 0);
  return {
    ...base,
    fee: base.fee + extra,
    tierId: tier.id,
    tierName: tier.name,
    carrierLabel: tier.carrier,
    etaMinutes: estimateGrabEtaMinutes(distanceKm, tier.id),
    tierLabel: extra > 0 ? `${tier.name} · ${base.tierLabel} (+${extra.toLocaleString('vi-VN')}đ)` : `${tier.name} · ${base.tierLabel}`,
  };
};

const DRIVERS_POOL = [
  { name: 'Nguyễn Hoàng Nam', phone: '0905 842 193', rating: '4.95', trips: 1842, vehicle: 'Honda Winner X · Túi giữ nhiệt WinMart' },
  { name: 'Trần Minh Tuấn', phone: '0938 614 275', rating: '4.92', trips: 1356, vehicle: 'Yamaha Exciter · GrabBike Express' },
  { name: 'Lê Quốc Khánh', phone: '0914 739 502', rating: '4.97', trips: 2190, vehicle: 'Honda AirBlade · Túi giữ nhiệt lạnh' },
];

export const buildGrabDispatchSession = ({
  orderCode = '',
  storeName = 'Siêu thị WinMart',
  storeAddress = '',
  storeLat,
  storeLng,
  destAddress = '',
  destLat,
  destLng,
  distanceKm = 3,
  tierId = 'GRAB_EXPRESS_SAVER',
  initialStage = 1,
} = {}) => {
  const seedNum = String(orderCode || '1001')
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const driver = DRIVERS_POOL[seedNum % DRIVERS_POOL.length];
  const addrFold = foldVn(`${storeAddress} ${destAddress}`);
  const platePrefix = addrFold.includes('hue')
    ? '75F1'
    : addrFold.includes('ha noi')
    ? '29D1'
    : addrFold.includes('da nang')
    ? '43C1'
    : addrFold.includes('gia lai')
    ? '81B2'
    : '59X2';
  const plateTail = `${100 + (seedNum % 899)}.${10 + ((seedNum * 7) % 89)}`;
  const etaMins = estimateGrabEtaMinutes(distanceKm, tierId);
  return {
    provider: 'GrabExpress',
    tierId,
    trackingCode: `GRAB-WM-${String(orderCode || '1001').replace(/[^A-Z0-9]/gi, '').slice(-6)}`,
    driverName: driver.name,
    driverPhone: driver.phone,
    driverRating: driver.rating,
    driverTrips: driver.trips,
    vehicle: driver.vehicle,
    plateNumber: `${platePrefix}-${plateTail}`,
    pinCode: String(1000 + ((seedNum * 37) % 9000)),
    stageIndex: initialStage,
    etaMinutes: etaMins,
    distanceKm: Number(distanceKm || 3),
    storeName,
    storeAddress,
    storeLat,
    storeLng,
    destAddress,
    destLat,
    destLng,
    messages: [
      {
        sender: 'driver',
        text: `Chào anh/chị, mình là tài xế Grab ${driver.name}. Mình đang nhận đơn tại ${storeName} và sẽ giao sớm nhất ạ!`,
        at: new Date().toISOString(),
      },
    ],
    updatedAt: new Date().toISOString(),
  };
};
