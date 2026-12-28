import { span, type Messages } from './messages.en.ts';

export const es: Messages = {
  ago: (seconds) => `hace ${span(seconds)}`,

  nav: {
    lookUp: 'Consultar',
    overview: 'Resumen',
    scenario: 'Escenario',
    method: 'Método',
    loans: 'Préstamos',
    sections: 'Secciones',
    skip: 'Ir al contenido',
    language: 'English',
    languageShort: 'EN',
    languageLabel: 'Switch to English',
    light: 'Usar el tema claro',
    dark: 'Usar el tema oscuro',
    readAgain: 'Leer de nuevo',
    readOnly: (network) => `Stellar ${network}. Solo lectura.`,
  },

  level: {
    open: 'Se puede liquidar ya',
    edge: 'Muy cerca de liquidarse',
    close: 'Cerca de liquidarse',
    room: 'Hay margen por ahora',
    unsure: 'Sin certeza',
    none: 'Sin deuda',
  },
  unpriced: 'Sin precio',

  moves: {
    can: (asset, falls, share) => `${asset} puede ${falls ? 'caer' : 'subir'} ${share}`,
    room: (asset, falls) => `${asset} puede ${falls ? 'caer' : 'subir'}`,
    happens: (asset, falls) => `${asset} ${falls ? 'cae' : 'sube'}`,
    if: (asset, falls) => `Si ${asset} ${falls ? 'cae' : 'sube'}`,
  },

  look: {
    label: 'Dirección de Stellar o número de cuenta de XOXNO',
    button: 'Consultar',
    invalid: 'Escribe una dirección (empieza con G o C, 56 caracteres) o un número de cuenta.',
  },

  home: {
    title: 'Mira qué tan lejos está tu préstamo de liquidarse',
    lead: 'Si el precio de tu garantía cae demasiado, otros pueden venderla para cubrir tu deuda. Safer muestra cuánto puede caer todavía, y qué hacer antes.',
    noWallet: 'Sin conectar tu billetera, sin dar ninguna clave.',
    example: 'Abrir un ejemplo',
    fall: 'Si el precio cae',
    demo: 'Un préstamo inventado. Cada capa es una caída de 5% en el precio. Muévelo y las capas de arriba se desprenden.',
    demoAlt: (room) => `Un préstamo inventado con ${room} de margen sobre la liquidación`,
    steps: 'De una dirección a una decisión',
    lookUp: 'Pega una dirección. Buscamos sus préstamos en XOXNO y Blend v2.1.',
    test: 'Prueba',
    testText: 'Mueve un precio o varios, y mira qué préstamo cae primero.',
    plan: 'Planea',
    planText: 'Mira cuánto ganas con un pago o un depósito antes de hacerlo.',
    contracts: 'Lee los contratos, no una copia',
    contractsText:
      'Cada protocolo decide con sus propios precios y reglas, así que leemos esos, y mostramos qué tan viejo es cada precio.',
    compared: 'Comparado con los propios contratos',
    comparedMainnet: 'Préstamos en mainnet que coinciden',
    comparedTestnet: 'Préstamos de prueba que coinciden',
    comparedOn: '25 y 28 de diciembre de 2026',
    comparedText:
      'Coincidir un día es evidencia, no una garantía. Los protocolos cambian sus reglas.',
    seeMethod: 'Ver el método',
    limits: 'Lo que Safer no hace',
  },

  limits: [
    [
      'No puede frenar una liquidación',
      'Te muestra qué tan lejos está y qué la mueve. Actuar depende de ti.',
    ],
    ['No vigila cuando no estás', 'Lee cuando la abres. Nada te avisa si un precio cae de noche.'],
    [
      'No puede ver el futuro',
      'Cada número vale para los precios que usan los contratos en ese momento, y solo entonces.',
    ],
  ],

  protocols: {
    health: 'Salud',
    prices: 'Precios',
    lookUpBy: 'Se busca por',
    newLoans: 'Préstamos nuevos',
    xoxno: {
      health: 'La publica su contrato. También la calculamos y comparamos.',
      prices:
        'Promedia dos fuentes, Reflector y RedStone. Vimos XLM con 11 a 15 minutos de atraso.',
      lookUpBy: 'Dirección o número de cuenta',
    },
    blend: {
      health: 'No la publica. La calculamos con los mismos pasos que su contrato.',
      prices:
        'Rechaza precios de más de 24 horas, así que uno puede tener horas y seguir contando.',
      newLoans:
        'Abiertos el 28 de diciembre de 2026. Si algún día se pausan, la página de tu préstamo lo dice.',
    },
  },

  method: {
    title: 'Cómo sacamos cada número',
    lead: 'La misma aritmética que los contratos, con datos leídos en un solo momento.',
    example: 'Un ejemplo, de principio a fin',
    sources: 'De dónde salen los datos',
    rounding: 'Cómo redondeamos',
    roundingText:
      'Siempre en tu contra: el margen se redondea hacia abajo y los montos a pagar hacia arriba. Si la pantalla dice 3.2%, tienes al menos eso con el precio mostrado.',
    privacy: 'Qué pasa con tu dirección',
    privacyText:
      'Tu navegador se la envía a Safer, y Safer pregunta por ella a un servidor de Stellar. No la guardamos ni la escribimos en un registro. Queda en la barra de direcciones, para que puedas guardar la página, y en el historial de tu navegador.',
  },

  example: {
    title: 'Esto es un ejemplo',
    text: 'Estos préstamos son inventados. No son de nadie, y sus precios no cambian.',
    name: (number) => `Ejemplo ${number}`,
    own: 'Dirección de ejemplo',
  },

  source: {
    xoxno: (account) => `XOXNO #${account}`,
    blend: (pool) => `Blend ${pool}`,
  },

  freshness: {
    reading: 'Leyendo…',
    now: 'Leído ahora mismo',
    read: (ago) => `Leído ${ago}`,
    offline: (ago) => `No pudimos leer de nuevo. Esto es de ${ago}`,
    staleTitle: (ago) => `Estos números son de ${ago}`,
    staleText: 'Los precios se mueven. Lee de nuevo antes de decidir algo.',
    offlineTitle: 'No pudimos conectar con Stellar',
    offlineText: (ago) =>
      `Estos números son de ${ago} y pueden haber cambiado. Si te preocupa, mira directamente en el protocolo.`,
  },

  loading: {
    title: 'Leyendo los contratos',
    lead: 'Suele tardar unos segundos. Los números de un préstamo deben ser del mismo momento, así que si Stellar avanza a mitad de la lectura, empezamos de nuevo.',
    slow: 'Está tardando más de lo normal. El servidor de Stellar puede estar ocupado. Seguimos intentando.',
  },

  failed: {
    unreachable: 'Ahora no podemos conectar con Stellar',
    unreachableText:
      'No sabemos cómo están tus préstamos. Si te preocupa, mira directamente en el protocolo.',
    busy: 'Hay demasiadas personas leyendo ahora',
    busyText: 'Todavía no sabemos cómo están tus préstamos. Reintenta en unos segundos.',
    invalid: 'Esa dirección no es válida',
    invalidText: 'Uno de sus caracteres está mal. Cópiala de nuevo desde tu billetera.',
    again: 'Reintentar',
    protocols: 'Abrir el protocolo',
  },

  nothing: {
    title: 'No encontramos préstamos ahí',
    lead: 'Puede ser una de tres cosas:',
    reasons: [
      ['Un error al escribir', 'Revisa la dirección o el número.'],
      ['Un préstamo cerrado', 'XOXNO elimina una cuenta cuando queda vacía.'],
      [
        'Un préstamo en Blend v2',
        'Solo leemos Blend v2.1, en su pool Fixed v2.1. Si tu préstamo es de la v2 o está en otro pool, revísalo en Blend: puede estar en riesgo.',
      ],
    ],
    openBlend: 'Abrir Blend',
  },

  overview: {
    first: (loan) => `${loan} necesita tu atención primero`,
    alone: (loan) => `${loan} es el único préstamo`,
    room: (move) => `${move} antes de que empiece su liquidación.`,
    openNow: 'Cualquiera puede liquidarlo ya. Revisa en el protocolo antes de pagar nada.',
    noTrigger: 'Ningún precio por sí solo está cerca de iniciar una liquidación.',
    unsure: 'Usa un precio viejo, así que su margen real puede ser menor.',
    remedy: (amount, asset, room) => `Pagar ${amount} ${asset} lo subiría a ${room}.`,
    open: (loan) => `Abrir ${loan}`,
    test: 'Probar una caída',
    collateral: 'Garantía',
    debt: 'Deuda',
    yours: 'Tuyo sin la deuda',
    nearest: 'Liquidación más cercana',
    inLoans: (count) => (count === 1 ? 'en 1 préstamo' : `en ${count} préstamos`),
    shareOf: (share) => `${share} de la garantía`,
    atPrices: 'a estos precios',
    drawing: 'Tus préstamos, a la misma escala',
    drawingText:
      'Cada capa es un cambio de 5% en el precio. La línea de abajo es la liquidación. Solo cuenta la altura.',
    separate: 'Cada préstamo se liquida por separado. Uno con margen no protege a los demás.',
    sideBySide: 'Préstamos lado a lado',
    columns: {
      loan: 'Préstamo',
      state: 'Estado',
      room: 'Margen',
      price: 'Precio de liquidación',
      health: 'Salud',
      debt: 'Deuda',
    },
    onlyTitle: 'Solo leemos Blend v2.1',
    onlyText:
      'Un préstamo en Blend v2, o en un pool que no sea Fixed v2.1, no aparece aquí. Si tienes uno, revísalo en Blend.',
    leftOut: (count) =>
      `Esta dirección tiene ${count} cuentas más de XOXNO que no leímos. Consúltalas por su número.`,
    unpricedToo:
      'Algunos préstamos no entran en estas sumas, porque el protocolo no tiene precio para ellos.',
  },

  triggers: {
    title: 'Qué iniciaría una liquidación',
    text: 'Cada precio moviéndose solo, primero el que más conviene vigilar. Lo que sigue al dólar o al euro va después, porque casi no se mueve.',
    none: 'Ningún precio por sí solo está cerca de iniciarla.',
  },

  loan: {
    before: (move) => `${move} antes de que empiece la liquidación`,
    open: 'Este préstamo se puede liquidar ya',
    openText: (protocol) =>
      `Puede que alguien ya lo esté haciendo. Abre ${protocol} y revisa antes de pagar nada.`,
    unsure: 'No podemos decir cuánto margen te queda',
    unsureText: (ago, move) =>
      `El contrato todavía usa un precio de ${ago}. Con ese precio, ${move}, pero el mercado pudo moverse más que eso.`,
    noTrigger: 'Ningún precio por sí solo está cerca de iniciar una liquidación',
    noTriggerText: 'Varios precios juntos todavía pueden hacerlo. Pruébalo en Escenario.',
    noDebt: 'Sin deuda, no hay nada que liquidar',
    noDebtText:
      'Este préstamo solo tiene garantía. Si pide prestado, aquí aparecerá su distancia a la liquidación.',
    usesPrice: (ago) =>
      `El contrato usa un precio de ${ago}. El mercado pudo moverse desde entonces, así que tu margen real puede ser menor.`,
    health: 'Salud',
    healthNote: 'la liquidación empieza bajo 1',
    price: 'Precio de liquidación',
    passed: 'Ya pasó',
    none: 'Ninguno',
    inUse: 'Precio en uso',
    withPrice: 'con el precio en uso',
    withOldPrice: 'con un precio viejo',
    disagreeTitle: 'Nuestro número y el del protocolo no coinciden',
    disagreeText: (theirs) =>
      `El protocolo dice ${theirs}. No confíes en ninguno hasta que lo revises allí.`,
    noBorrowTitle: 'Este pool no da préstamos nuevos',
    noBorrowText: 'Todavía puedes pagar, agregar garantía y retirar.',
    frozenTitle: 'Este pool está congelado',
    frozenText: 'Todavía puedes pagar y retirar. Nadie puede pedir prestado ni agregar garantía.',
    drawing: 'Tu margen, capa por capa',
    drawingText: 'Cada capa es un cambio de 5% en el precio. La línea de abajo es la liquidación.',
    asset: 'Activo',
    slide: 'Desliza para ver qué queda.',
    healthWould: (health) => `La salud sería ${health}.`,
    healthOpen: (health) => `La salud sería ${health} y cualquiera podría liquidar este préstamo.`,
    withPlan: (health) => `Con tu plan, ${health}.`,
    withPlanNoDebt: 'Con tu plan no quedaría deuda.',
  },

  drawing: {
    left: 'Queda',
    lastKnown: 'Último dato',
    lost: 'Se pierde con el cambio',
    gained: 'Se gana con tu plan',
    ofRoom: 'de margen hoy',
    after: 'tras el cambio',
    today: 'hoy',
    withPlan: 'con tu plan',
    still: 'todavía queda',
    nothing: 'no queda nada',
    starts: (price) => `La liquidación empieza en ${price}`,
    startsHere: 'Aquí empieza la liquidación',
    isOpen: 'La liquidación está abierta',
    allLoans: 'Los préstamos dibujados a la misma escala',
  },

  cost: {
    title: 'Cuánto te costaría una liquidación',
    start: (name, price) => `Cuando empieza, con ${name} a ${price}.`,
    past: (name, price) => `Si nadie la inicia hasta que ${name} está a ${price}.`,
    now: 'Con los precios en uso ahora.',
    evenly: 'Cuando empieza, si toda tu garantía pierde valor por igual.',
    how: 'Alguien paga parte de tu deuda y se lleva garantía que vale más. Pierdes la diferencia.',
    lose: 'Perderías',
    upTo: 'Perderías hasta',
    early: 'si alguien actúa pronto',
    late: 'si nadie lo hace en 17 minutos',
    share: (share) => `${share} de tu garantía`,
    repaid: 'Deuda que pagan por ti',
    taken: 'Garantía que se llevan',
    of: (total) => `de ${total}`,
    xoxno:
      'Es lo máximo que se lleva una sola liquidación con ese precio. Puede llevarse menos, y puede haber otra si los precios se siguen moviendo. Sale de las reglas que publica XOXNO, porque todavía no hemos visto una real con la cual compararlo.',
    blend:
      'Blend subasta tu garantía, así que el costo depende de cuándo la tome alguien. Las tres subastas que vimos en diciembre de 2026 se tomaron a los 15 minutos y costaron cerca de 1% de la deuda que pagaron. Después de 17 minutos el costo sigue subiendo, y a los 33 se pierde toda la garantía ofrecida. Puede haber otra si los precios se siguen moviendo.',
    under: 'Para entonces tu garantía no cubriría la deuda, y podrías perderla toda.',
  },

  plan: {
    title: 'Planea un pago o un depósito',
    text: 'Mira qué cambia antes de hacerlo.',
    kind: 'Tipo de plan',
    repay: 'Pagar',
    add: 'Agregar garantía',
    amount: 'Monto',
    goal: 'O ve directo a una salud de',
    noDebt: 'Sin deuda',
    notEnough: 'Todavía no alcanza: la liquidación seguiría abierta.',
    oldPrice: 'Calculado con un precio viejo, así que puede no alcanzar.',
    notNow: 'El pool no recibe garantía ahora.',
    before: 'Antes',
    after: 'Después',
    go: (protocol) => `Ir a ${protocol}`,
    text2:
      'Safer solo lee. Esto lo haces en el protocolo, con tu propia billetera. Aquí no se cuentan las comisiones ni el saldo de tu billetera.',
  },

  holdings: {
    made: 'Cómo sale el número',
    madeText: 'Lo que cuenta tu garantía, dividido entre lo que cuenta tu deuda.',
    has: 'Qué tiene esta cuenta',
    asset: 'Activo',
    amount: 'Cantidad',
    price: 'Precio',
    value: 'Valor',
    share: 'Parte que cuenta',
    counts: 'Cuenta como',
    collateral: 'Garantía',
    debt: 'Deuda',
    same: 'El protocolo publica el mismo número.',
    ours: 'Blend no publica un factor de salud. Este es nuestro cálculo, con los mismos pasos que su contrato.',
  },

  unpricedLoan: {
    title: 'Ahora mismo no hay factor de salud',
    lead: (asset) =>
      `El protocolo no acepta en este momento su propio precio de ${asset}. Cualquier número aquí sería una suposición, así que no mostramos ninguno.`,
    note: 'Solo falta el precio',
    noteText:
      'Las cantidades de abajo salen del contrato. Pagar o agregar garantía sí baja tu riesgo.',
  },

  scenario: {
    start: '¿Y si se mueven los precios?',
    lead: 'Mueve varios precios a la vez y mira cómo reacciona cada préstamo.',
    none: 'Ninguno de tus préstamos se liquidaría con estos precios',
    one: (loan) => `${loan} se podría liquidar con estos precios`,
    many: (count, all) => `${count} de tus ${all} préstamos se podrían liquidar con estos precios`,
    prices: 'Precios',
    pricesText: 'Cambio frente al precio que usa cada contrato.',
    presets: 'Todo menos los dólares',
    today: 'Hoy',
    left: 'Qué queda',
    health: (loan) => `${loan}, salud`,
    caution:
      'Esto es aritmética, no un pronóstico. En una caída real, los precios, el interés y las comisiones se mueven juntos, y la liquidación puede llegar antes.',
  },

  foot: 'Safer solo lee. No puede mover fondos, frenar una liquidación ni avisarte cuando no estás.',
};
