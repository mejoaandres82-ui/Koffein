(function () {
  "use strict";

  // Fotografía editorial temporal bajo Unsplash License. No son fotografías de los productos de Koffein.
  // Reemplazar con fotografía real, aprobada por Koffein, en cuanto esté disponible.
  // Fotos temporales de Pexels con licencia gratuita; son referencias visuales, no productos Koffein.
  // Sustituir por fotos propias aprobadas antes de usar como catálogo comercial definitivo.
  var photos = {
    espresso: {
      url: "https://images.pexels.com/photos/12821515/pexels-photo-12821515.jpeg?auto=compress&cs=tinysrgb&w=720&q=78",
      source: "https://www.pexels.com/photo/espresso-and-latte-on-table-12821515/",
      credit: "Olena Bohovyk",
      alt: "Fotografía de espresso y latte sobre una mesa de madera. Imagen temporal de referencia."
    },
    filter: {
      url: "https://images.pexels.com/photos/5745641/pexels-photo-5745641.jpeg?auto=compress&cs=tinysrgb&w=720&q=78",
      source: "https://www.pexels.com/photo/fresh-drip-coffee-with-filter-5745641/",
      credit: "Ryutaro Tsukata",
      alt: "Café preparado con filtro y carafe de vidrio. Imagen temporal de referencia."
    },
    coffee: {
      url: "https://images.pexels.com/photos/12821515/pexels-photo-12821515.jpeg?auto=compress&cs=tinysrgb&w=720&q=78",
      source: "https://www.pexels.com/photo/espresso-and-latte-on-table-12821515/",
      credit: "Olena Bohovyk",
      alt: "Café con leche y espresso en mesa de madera. Imagen temporal de referencia."
    },
    tea: {
      url: "https://images.pexels.com/photos/31251534/pexels-photo-31251534.jpeg?auto=compress&cs=tinysrgb&w=720&q=78",
      source: "https://www.pexels.com/photo/ceramic-teapot-and-cup-of-green-tea-on-tray-31251534/",
      credit: "Anh Nguyen",
      alt: "Taza y tetera con té verde. Imagen temporal de referencia."
    },
    matcha: {
      url: "https://images.pexels.com/photos/13610948/pexels-photo-13610948.jpeg?auto=compress&cs=tinysrgb&w=720&q=78",
      source: "https://www.pexels.com/photo/green-tea-in-a-cup-13610948/",
      credit: "Valeriya Kobzar",
      alt: "Matcha espumoso en taza sobre fondo verde. Imagen temporal de referencia."
    },
    cold: {
      url: "https://images.pexels.com/photos/34046801/pexels-photo-34046801.jpeg?auto=compress&cs=tinysrgb&w=720&q=78",
      source: "https://www.pexels.com/photo/cold-brew-coffee-with-ice-served-in-a-glass-34046801/",
      credit: "Nguyễn Tiến Thịnh",
      alt: "Cold brew con hielo en vaso de vidrio. Imagen temporal de referencia."
    },
    bagel: {
      url: "https://images.pexels.com/photos/9691645/pexels-photo-9691645.jpeg?auto=compress&cs=tinysrgb&w=720&q=78",
      source: "https://www.pexels.com/photo/a-close-up-shot-of-a-bagel-sandwich-on-a-plate-9691645/",
      credit: "April Miyako",
      alt: "Bagel con salmón y vegetales. Imagen temporal de referencia, no es la receta exacta de Koffein."
    },
    bowl: {
      url: "https://images.pexels.com/photos/17942483/pexels-photo-17942483.jpeg?auto=compress&cs=tinysrgb&w=720&q=78",
      source: "https://www.pexels.com/photo/salad-bowl-served-in-a-restaurant-17942483/",
      credit: "Sergio Arreola",
      alt: "Bowl de ensalada con ingredientes frescos. Imagen temporal de referencia, no es la receta exacta de Koffein."
    },
    dessert: {
      url: "https://images.pexels.com/photos/36032861/pexels-photo-36032861.jpeg?auto=compress&cs=tinysrgb&w=720&q=78",
      source: "https://www.pexels.com/photo/decadent-dessert-with-ice-cream-and-brownie-36032861/",
      credit: "neilstha firman",
      alt: "Brownie con helado y salsa de chocolate. Imagen temporal de referencia, no es el postre exacto de Koffein."
    },
    brownie: {
      url: "https://images.pexels.com/photos/36032861/pexels-photo-36032861.jpeg?auto=compress&cs=tinysrgb&w=720&q=78",
      source: "https://www.pexels.com/photo/decadent-dessert-with-ice-cream-and-brownie-36032861/",
      credit: "neilstha firman",
      alt: "Brownie con helado. Imagen temporal de referencia, no es el brownie exacto de Koffein."
    }
  };

  var products = {
    "doble": { hook: "¿Te basta una pausa breve?", value: "Espresso servido en taza pequeña: el café ocupa el centro de la preparación.", photo: "coffee" },
    "americano": { hook: "¿Quieres alargar el momento del espresso?", value: "Espresso con agua; una taza más larga sin añadir leche a la preparación descrita.", photo: "espresso" },
    "cappuccino": { hook: "¿Te apetece café acompañado de leche?", value: "Espresso y leche texturizada en una preparación clásica.", photo: "coffee" },
    "flat-white": { hook: "¿Buscas una taza donde café y leche vayan juntos?", value: "Espresso con leche texturizada; una elección directa para ese equilibrio en la taza.", photo: "espresso" },
    "latte": { hook: "¿Hoy prefieres una bebida de café con leche?", value: "Una preparación sencilla de espresso con leche.", photo: "coffee" },
    "mocha": { hook: "¿Se te antoja juntar café y chocolate?", value: "Esta bebida reúne los dos sabores que aparecen en su descripción de carta.", photo: "espresso" },
    "affogato": { hook: "¿Café o postre? Puedes reunir ambos.", value: "Espresso servido con helado: dos momentos en una sola preparación.", photo: "dessert" },
    "chemex": { hook: "¿Te gustaría detenerte en el método?", value: "Café preparado en Chemex. La carta contempla opción caliente o fría; confirma cuál está disponible hoy.", photo: "filter" },
    "aeropress": { hook: "¿Quieres probar el café preparado de otra manera?", value: "Una taza elaborada en AeroPress; pregunta qué café tienen disponible para este método.", photo: "filter" },
    "v60": { hook: "¿Te interesa una preparación filtrada?", value: "Café preparado en V60. Consulta en barra el origen disponible para tu taza.", photo: "filter" },
    "prensa-francesa": { hook: "¿Prefieres un café preparado por inmersión?", value: "La prensa francesa es el método indicado en la carta para esta preparación.", photo: "filter" },
    "cold-brew": { hook: "¿Hoy te apetece café preparado en frío?", value: "Café preparado en frío; consulta en barra la disponibilidad del día.", photo: "cold" },
    "jazmin": { hook: "¿Te gustaría cambiar el café por una taza de té?", value: "Té verde de jazmín. El precio individual no se distingue en la carta transcrita; consúltalo en barra.", photo: "tea" },
    "good-feeling": { hook: "¿Te apetece una pausa con té verde?", value: "Una mezcla de té verde para elegir algo distinto al espresso.", photo: "tea" },
    "golden-lavanda": { hook: "¿Buscas una taza de té negro?", value: "La carta registra Golden Lavanda como mezcla de té negro; la receta detallada está por confirmar.", photo: "tea" },
    "abril-en-mexico": { hook: "¿Hoy prefieres té negro?", value: "Abril en México aparece en la carta como té negro. La atribución del precio requiere confirmación.", photo: "tea" },
    "chai-herbal": { hook: "¿Quieres una infusión en lugar de café?", value: "Chai Herbal aparece en la sección de tisanas; consulta en barra su mezcla e ingredientes.", photo: "tea" },
    "maracuya": { hook: "¿Te gustaría una tisana con nombre de fruta?", value: "Maracuyá está en la selección de tisanas. La receta e ingredientes deben confirmarse en barra.", photo: "tea" },
    "moras-selva": { hook: "¿Te apetece explorar una tisana?", value: "Moras de la Selva forma parte de la carta de tisanas; pregunta por sus ingredientes.", photo: "tea" },
    "taro-caliente": { hook: "¿Quieres una bebida caliente fuera de lo habitual?", value: "Taro servido caliente; una alternativa a las bebidas de espresso.", photo: "coffee" },
    "p-spice": { hook: "¿Te llamó la atención P. Spice?", value: "El nombre y la receta completos necesitan confirmación de Koffein. Consulta antes de elegir.", photo: "coffee" },
    "chai-caliente": { hook: "¿Se te antoja una bebida caliente con chai?", value: "Chai servido caliente. Pregunta por los ingredientes y la preparación del día.", photo: "coffee" },
    "agua-mineral": { hook: "¿Quieres algo sencillo para acompañar?", value: "Agua mineral para acompañar tu café o alimento.", photo: "cold" },
    "soda": { hook: "¿Prefieres una bebida sin café?", value: "Soda, una opción sencilla para acompañar tu pedido.", photo: "cold" },
    "frappe-chai": { hook: "¿Te gusta el chai y hoy lo prefieres frío?", value: "Frappé sabor chai; consulta en barra la base e ingredientes de la preparación.", photo: "cold" },
    "frappe-taro": { hook: "¿Te apetece una bebida fría de taro?", value: "Taro en versión frappé, para elegir una preparación fría.", photo: "cold" },
    "frappe-pumpkin": { hook: "¿Quieres una bebida fría con sabor Pumpkin Spice?", value: "La carta registra este frappé por su sabor; consulta en barra la composición y disponibilidad.", photo: "cold" },
    "smoothie-mango": { hook: "¿Te apetece un smoothie de mango?", value: "La carta identifica el sabor mango; consulta los ingredientes y la base antes de pedir.", photo: "cold" },
    "smoothie-fresa": { hook: "¿Hoy elegirías fresa?", value: "Smoothie de fresa según la carta. Pregunta por la receta y sus ingredientes.", photo: "cold" },
    "smoothie-pendiente": { hook: "¿Te interesa el tercer smoothie?", value: "La carta transcrita registra una tercera opción, pero el sabor no es legible. Confírmalo en barra.", photo: "cold" },
    "usucha": { hook: "¿Quieres conocer el matcha en una preparación clásica?", value: "Usucha aparece en la selección de matcha. Consulta en barra cómo lo preparan y qué contiene.", photo: "matcha" },
    "koicha": { hook: "¿Te interesa otra forma de tomar matcha?", value: "Koicha es la segunda preparación de matcha que aparece en la carta.", photo: "matcha" },
    "matcha-frappe": { hook: "¿Hoy elegirías matcha frío?", value: "Matcha en versión frappé; pregunta por su base y por los ingredientes de la receta.", photo: "matcha" },
    "matcha-caliente": { hook: "¿Prefieres tomar el matcha caliente?", value: "Matcha servido caliente. Una preparación distinta al café.", photo: "matcha" },
    "cacao-clasico": { hook: "¿Te apetece una bebida de cacao?", value: "La versión clásica de cacao que aparece en la carta.", photo: "coffee" },
    "cacao-fermentado": { hook: "¿Te da curiosidad el cacao fermentado?", value: "Así aparece nombrada esta bebida en la carta. El nombre no confirma qué ingrediente o proceso fue fermentado.", photo: "coffee" },
    "cacao-cardamomo": { hook: "¿Quieres combinar cacao y cardamomo?", value: "La carta identifica ambos en el nombre de esta bebida.", photo: "coffee" },
    "bagel-serrano": { hook: "¿Necesitas algo salado para acompañar el café?", value: "Queso crema, jamón serrano, tomate, cebolla morada y pesto de albahaca en un bagel.", photo: "bagel" },
    "bagel-vegetariano": { hook: "¿Te apetece una opción sin carne?", value: "Calabaza y champiñón asados, queso crema, cebolla morada, aderezo casero y sauerkraut en bagel.", photo: "bagel" },
    "bagel-pavo": { hook: "¿Buscas una opción salada con pavo?", value: "Pechuga de pavo, aguacate, lechuga, queso crema, cebolla morada y sauerkraut en bagel.", photo: "bagel" },
    "bagel-roast-beef": { hook: "¿Te apetece un bagel con roast beef?", value: "Roast beef, espinaca, tomate, aguacate, queso crema y cebolla morada.", photo: "bagel" },
    "bagel-salmon": { hook: "¿Te gustaría algo con salmón ahumado?", value: "Salmón ahumado con alcaparras, pepino, tomate, cebolla morada, pimienta negra y queso crema.", photo: "bagel" },
    "bowl-mediterraneo": { hook: "¿Quieres algo con varios ingredientes en un mismo plato?", value: "Espinaca, manzana, arándano, frambuesa, queso de cabra, ajonjolí, almendra y aderezo casero. Parte de la ficha está pendiente de confirmar.", photo: "bowl" },
    "bowl-cesar": { hook: "¿Prefieres un bowl con pollo?", value: "Mix de lechugas, pollo asado, tomate cherry, aderezo César casero, parmesano y crutones. El nombre comercial se confirma en barra.", photo: "bowl" },
    "strudel": { hook: "¿Te gustaría cerrar la visita con un postre?", value: "Strudel de manzana. La carta muestra dos precios distintos; confirma el vigente y si está disponible con helado.", photo: "dessert" },
    "cheesecake": { hook: "¿Se te antoja una porción de cheesecake?", value: "Un postre clásico para acompañar tu bebida. Precio vigente por confirmar.", photo: "dessert" },
    "panque": { hook: "¿Prefieres algo sencillo para acompañar el café?", value: "Panqué de la selección Koffein. Pregunta por el sabor disponible y el precio vigente.", photo: "dessert" },
    "brownie": { hook: "¿Quieres acompañar tu bebida con chocolate?", value: "Brownie en porción individual; una elección directa para sumar algo dulce a tu café.", photo: "brownie" },
    "galleta-una": { hook: "¿Solo quieres un pequeño acompañamiento?", value: "Una galleta individual para sumar a tu bebida.", photo: "dessert" },
    "galletas-tres": { hook: "¿Prefieres compartir o guardar otra para después?", value: "Tres galletas en una sola porción.", photo: "dessert" },
    "pie-limon": { hook: "¿Te apetece un postre de limón?", value: "Pie de limón según la carta; consulta ingredientes y disponibilidad del día.", photo: "dessert" },
    "bourbune-ambar": { hook: "¿Quieres llevar a casa un café de Puebla?", value: "Natural, variedad Bourbune, a 1,300 msnm. Koffein describe notas de fresa, zarzamora, mandarina y chocolate con leche. Elige presentación y molienda en la tienda oficial.", photo: "filter" },
    "dinastia-altamirano": { hook: "¿Te gustaría explorar un café de Veracruz?", value: "Proceso lavado de Finca El Estribo, a 1,300 msnm. La ficha de Koffein reporta notas de frutos rojos, dulce de leche, chocolate y nueces.", photo: "filter" },
    "el-mirador": { hook: "¿Buscas un café para distintos métodos?", value: "Lavado de Zapotitlán de Méndez, Puebla. Koffein lo describe como balanceado y versátil para espresso, filtrados o cold brew.", photo: "filter" },
    "granel-1kg": { hook: "¿Quieres abastecerte de café para casa o equipo?", value: "Presentación a granel de 1 kg. Confirma el origen disponible, molienda y precio.", photo: "filter" },
    "granel-500g": { hook: "¿Prefieres una presentación intermedia?", value: "Presentación a granel de 500 g. Pregunta por el café disponible y el tipo de molienda.", photo: "filter" },
    "granel-250g": { hook: "¿Quieres comenzar con una bolsa más pequeña?", value: "Presentación a granel de 250 g. Confirma origen, molienda y precio vigente.", photo: "filter" },
    "helado": { hook: "¿Quieres sumar helado a tu pedido?", value: "Porción de helado; pregunta por el sabor disponible y si corresponde a la opción de vainilla para strudel.", photo: "dessert" },
    "carga-espresso": { hook: "¿Quieres un espresso adicional en tu bebida?", value: "Carga adicional de espresso para personalizar tu preparación.", photo: "espresso" },
    "leche-vegetal": { hook: "¿Necesitas cambiar la leche de tu bebida?", value: "Opción de leche vegetal con costo adicional. Confirma el tipo disponible y sus ingredientes.", photo: "coffee" },
    "chiles-soya": { hook: "¿Quieres sumar un complemento a tu alimento?", value: "Chiles en soya, ofrecidos como extra en la carta. Consulta ingredientes y alérgenos.", photo: "bagel" },
    "honey-mustard": { hook: "¿Te gustaría acompañar tu alimento con otro aderezo?", value: "Honey Mustard como complemento. Consulta ingredientes y alérgenos en barra.", photo: "bagel" }
  };

  // Ficha alimentaria editable. Todo queda pendiente hasta recibir confirmación del establecimiento.
  var pendingNutrition = {
    sugarFree: "Por confirmar",
    noAddedSugar: "Por confirmar",
    lactoseFree: "Por confirmar",
    glutenFree: "Por confirmar",
    vegan: "Por confirmar",
    allergens: "Por confirmar con Koffein",
    crossContact: "Por confirmar con Koffein"
  };
  Object.keys(products).forEach(function (id) {
    products[id].nutrition = Object.assign({}, pendingNutrition, products[id].nutrition || {});
    products[id].photoStatus = "referencia_temporal";
  });

  window.KCXMenuEditorial = { photos: photos, products: products };
})();
