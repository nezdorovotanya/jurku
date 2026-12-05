(function(root){
/* Цвета и покрытия сайта: эмаль, линолеум, короба */
const LINO = [['4176', 'Грибной беж', '#C8C7C1', 'Mushroom'], ['4175', 'Галечный', '#A3A29E', 'Pebble'], ['4132', 'Пепельный', '#808582', 'Ash'], ['4001', 'Глиняный', '#CCB88D', 'Clay'],
  ['v628', 'Подсолнух', '#E0A62B', 'Sunflower', 'Tarkett Veneto xf²', '628'], ['v645', 'Карминный', '#D42216', 'Carmine', 'Tarkett Veneto xf²', '645'],
  ['4183', 'Фисташковый', '#ADBB9D', 'Pistachio'], ['4184', 'Оливковый', '#737865', 'Olive'], ['4174', 'Хвойный', '#404E47', 'Conifer'],
  ['4004', 'Голубая дымка', '#94AFAB', 'Blue Haze'], ['v665', 'Океан', '#3F547D', 'Ocean', 'Tarkett Veneto xf²', '665'], ['4023', 'Чёрный', '#3F3F3F', 'Nero']];
const PAINTS = [['sage', 'Шалфей', '#C5CFB2'], ['clay', 'Терракота', '#B5583F'], ['sky', 'Голубой', '#A9C1D7'], ['greige', 'Серо-бежевый', '#C9C6BF'], ['white', 'Белый', '#F0EFEA'], ['graphite', 'Графит', '#3C3D3E'],
  ['olive', 'Оливковый', '#8D8C5F'], ['ochre', 'Охра', '#C99A4B'], ['rose', 'Пыльная роза', '#D4B2A6'], ['navy', 'Тёмно-синий', '#2F4157'], ['forest', 'Еловый', '#3E5546'],
  ['lemon', 'Лимонный', '#E2CF56', 'NCS S 1050-G90Y']];
const BOXES = [['oak', 'Дуб натуральный', '#C9A271'], ['smoked', 'Дуб копчёный', '#5E4433']];
root.KCOL={LINO,PAINTS,BOXES,hex:(l,v)=>(l.find(o=>o[0]===v)||l[0])[2]};
})(typeof window!=='undefined'?window:globalThis);
