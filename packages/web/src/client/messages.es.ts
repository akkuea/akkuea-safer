import { span, type Messages } from './messages.en.ts';

export const es: Messages = {
  ago: (seconds) => `hace ${span(seconds)}`,

  nav: {
    lookUp: 'Consultar',
    open: 'Abrir la app',
    openShort: 'Abrir',
    demo: 'Rescate',
    about: 'Qué es Safer',
    more: 'Más sobre Safer',
    docs: 'Documentación (en inglés)',
    overview: 'Resumen',
    scenario: 'Escenario',
    method: 'Método',
    practice: 'Practicar',
    loans: 'Préstamos',
    sections: 'Secciones',
    skip: 'Ir al contenido',
    language: 'English',
    languageShort: 'EN',
    languageLabel: 'Switch to English',
    light: 'Usar el tema claro',
    dark: 'Usar el tema oscuro',
    readAgain: 'Leer de nuevo',
    readOnly: (network) =>
      network === 'testnet'
        ? 'Stellar testnet. Dinero de prueba.'
        : `Stellar ${network}. Solo lectura.`,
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

  tower: {
    word: (falls) => (falls ? 'CAER?' : 'SUBIR?'),
    ask: '¿Cuánto puede',
    lead: 'Cada capa es una caída de 5% en el precio. Cuando no queda ninguna, otros pueden vender tu garantía para cubrir tu deuda.',
    layers: 'Cada capa es un cambio de 5% en el precio.',
    invented:
      'Préstamo inventado: 18,000 XLM de garantía, 1,071 USDC de deuda. La red es un pago que firmas antes. Alguien tiene que enviarlo a tiempo, así que no es una garantía. Hoy solo funciona en testnet.',
    crash: (falls) => (falls ? 'Desplomar el precio' : 'Disparar el precio'),
    net: { off: 'Poner la red', on: 'Red puesta', used: 'Poner otra red' },
    sound: 'Sonido',
    again: 'Levantarla sin red',
    againNet: 'Levantarla con red',
    lost: (at) => `Liquidado a ${at}`,
    lostText:
      'Quien paga la deuda se lleva garantía, más un premio. Si mañana el precio se recupera, esa garantía no vuelve.',
    today: 'Hoy',
    now: 'Ahora',
    left: (room) => `queda ${room}`,
    priceOf: (asset) => `Precio de ${asset}`,
    value: (price, room) => `${price}, queda ${room} antes de la liquidación`,
    starts: 'La liquidación empieza en',
    startsNow: 'Ahora la liquidación empieza en',
    paid: (amount) => `La red pagó ${amount}. Ya se usó.`,

    yours: 'Tu préstamo, como está ahora',
    open: 'Ver todo el préstamo',
    another: 'Consultar otra dirección',
    couldLose: (at) => `A ${at} te pueden liquidar`,
    pretend:
      'Mueve el precio como quieras: solo se simula, y no se firma ni se mueve nada. Las redes funcionan solo en testnet, por ahora.',
    view: 'Verlo como torre',
  },

  home: {
    oneClick: 'Un clic, en la red de pruebas de Stellar. Sin billetera y sin dinero real.',
    play: 'O juega con este préstamo inventado:',
    close: '¿A qué altura estás tú?',
    closeText:
      'Pega tu dirección y se levanta tu propia torre. Tarda unos segundos, y no pide billetera.',
    closeAsk: 'Levantar mi torre',
    steps: 'De una dirección a una decisión',
    lookUp: 'Pega una dirección. Buscamos sus préstamos en XOXNO y Blend v2.1.',
    test: 'Prueba',
    testText: 'Mueve un precio o varios, y mira qué préstamo cae primero.',
    plan: 'Planea',
    planText: 'Mira cuánto ganas con un pago o un depósito antes de hacerlo.',
    net: 'Un pago que te espera',
    netText:
      'Fírmalo una vez, hoy. Si tu salud baja del límite mientras duermes, otra persona puede enviarlo por ti, y lo único que puede hacer con él es pagar tu deuda.',
    netParts: [
      [
        'El préstamo sigue siendo tuyo',
        'Se queda en XOXNO o en Blend, a tu nombre. No hay un contrato nuestro.',
      ],
      ['Las llaves también', 'Quien vigila tiene una firma, para un solo pago, que vence.'],
      ['Paga una sola vez', 'Stellar acepta cada firma una vez, y rechaza cualquier cambio.'],
    ],
    ownPace: 'Hacerlo paso a paso',
    contracts: 'Lee los contratos, no una copia',
    contractsText:
      'Cada protocolo decide con sus propios precios y reglas, así que leemos esos, y mostramos qué tan viejo es cada precio.',
    compared: 'Comparado con los propios contratos',
    comparedMainnet: 'Préstamos en mainnet que coinciden',
    comparedTestnet: 'Préstamos de prueba que coinciden',
    comparedMainnetOn: 'todos los que hallamos el 29 de diciembre de 2026',
    comparedOn: '25 y 28 de diciembre de 2026',
    comparedText:
      'Coincidir un día es evidencia, no una garantía. Los protocolos cambian sus reglas.',
    seeMethod: 'Ver el método',
    limits: 'Lo que Safer no hace',
  },

  start: {
    title: '¿Qué préstamo quieres ver?',
    lead: 'Pega una dirección de Stellar y se levanta su torre, con lo que dicen sus contratos ahora mismo. Solo lee, así que no necesitas una billetera.',
    without: '¿No tienes uno a mano? Prueba con esto',
    demo: [
      'Mira cómo se rescata un préstamo',
      'Con un clic se abre un préstamo real en la red de pruebas, se hace caer y su red lo salva.',
    ],
    practice: [
      'Hazlo tú',
      'Abre un préstamo con dinero de prueba, firma su red, intenta robar con ella y hazlo caer.',
    ],
    example: [
      'Primero da una vuelta',
      'Tres préstamos inventados, para ver todo lo que Safer dice de uno.',
    ],
    openExample: 'Abrir el ejemplo',
    nets: 'Tus redes de seguridad',
    netsText: 'Las que firmaste en este navegador, en la red de pruebas.',
  },

  demo: {
    watch: 'Ver un rescate real',
    title: 'Mira cómo se rescata un préstamo',
    lead: 'Un clic abre un préstamo real, firma su red de seguridad, intenta robar con ella, hace caer el préstamo y deja que la red lo pague. El préstamo, su caída y el rescate son transacciones reales en la red de pruebas de Stellar.',
    on: (protocol) => `Rescatar uno en ${protocol}`,
    key: 'Usa una llave de práctica que este navegador crea y guarda. Sin billetera y sin dinero real.',
    slowly: 'Prefiero hacer cada paso yo',
    again: 'Intentar de nuevo',
    saved: 'La red lo salvó',
    savedText: (seconds) =>
      `${seconds} segundos desde tu clic. Con el préstamo abajo, nadie tuvo que firmar nada. Sin la red, seguiría ahí.`,
    stopped: 'Se detuvo a medio camino',
    moved: (protocol) =>
      `Al otro mercado de prueba no le quedaba nada que prestar, así que este es en ${protocol}.`,
    mine: 'Consultar mi préstamo',
    seeNet: 'Abrir esta red',
    see: 'Verla',
    steps: {
      open: { name: 'Abrir un préstamo real', now: 'Abriendo un préstamo real' },
      sign: { name: 'Firmar un pago para después', now: 'Firmando su red de seguridad' },
      steal: { name: 'Intentar robar con esa firma', now: 'Intentando robar con ella' },
      fall: { name: 'Hacer caer el préstamo', now: 'Haciendo caer el préstamo' },
      rescue: { name: 'Dejar que la red lo pague', now: 'La red lo tiene' },
      return: { name: 'Devolver el dinero de prueba', now: 'Devolviendo el dinero' },
    },
    opened: (collateral, debt, health) =>
      `${collateral} de garantía, ${debt} de deuda. Salud ${health}.`,
    signed: (paid, limit) => `Pagar ${paid} si la salud baja de ${limit}.`,
    refused: (times) =>
      times === 1 ? 'Stellar rechazó el único intento.' : `Stellar rechazó los ${times} intentos.`,
    falling: 'Se sacó garantía. Falta que la red responda.',
    fell: (health) => `Se sacó garantía, y la salud bajó a ${health}.`,
    paid: (paid, health) => `Pagó ${paid}, y la salud es ${health} otra vez.`,
    returned: 'Para que quien venga después también pueda pedirlo.',
  },

  limits: [
    [
      'No puede frenar una liquidación',
      'Te muestra qué tan lejos está y qué la mueve. Actuar depende de ti.',
    ],
    [
      'No vigila cuando no estás',
      'Esta página lee tu préstamo cuando la abres. Para enterarte de noche de que un precio cayó, usa el comando que escribe a tu Telegram.',
    ],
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
    signing: 'Qué pasa cuando firmas',
    signingText:
      'Solo en testnet. Safer prepara el pago, tu navegador o tu billetera lo firma, y Safer lo envía. La llave nunca sale de tu lado. Una red de seguridad va en la dirección de su página, y Safer la ve cuando esa página mira el préstamo, pero no la guarda. Quien tenga esa dirección puede enviarla, y solo tú puedes cancelarla.',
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
    noPrice: 'Ningún precio',
    byItself: 'la inicia por sí solo',
    startsHere: 'Aquí empieza la liquidación',
    after: 'tras el cambio',
    today: 'hoy',
    withPlan: 'con tu plan',
    starts: (price) => `La liquidación empieza en ${price}`,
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
    rehearse: 'Ensayarlo',
    accepted: 'El contrato lo aceptaría',
    acceptedText: 'El préstamo existe y la billetera tiene el dinero.',
    short: 'Esa billetera no tiene suficiente',
    shortText: 'Todavía no puede pagar esta cantidad.',
    wouldRefuse: 'El contrato lo rechazaría',
    wouldRefuseText: (code) => `Respondió con un error${code}.`,
    rehearsedAt: (ledger) =>
      `Le preguntamos en el ledger ${ledger}, y no se firmó ni se envió nada.`,
    repayNow: 'Pagar ahora',
    addNow: 'Agregarla ahora',
    done: 'Pagado',
    testMoney: 'Dinero de prueba, en un contrato real. Tu billetera lo firma y Safer lo envía.',
    text2:
      'Safer solo lee. Esto lo haces en el protocolo, con tu propia billetera. Aquí no se cuentan las comisiones ni el saldo de tu billetera.',
  },

  check: {
    title: 'No tienes que creernos',
    xoxno:
      'Pregúntale al contrato de XOXNO la salud de este préstamo, y mírala junto a la nuestra.',
    blend:
      'Blend no publica la salud, pero rechaza todo lo que deje un préstamo por debajo de su límite. Así que decimos lo máximo que dejaría salir de este, y le preguntamos por eso y por una unidad más. No se firma ni se envía nada.',
    ask: 'Preguntar al contrato',
    again: 'Preguntar otra vez',
    asking: 'Preguntando…',
    contract: 'El contrato',
    borrow: 'Pedir',
    withdraw: 'Retirar',
    allowed: 'Lo permite',
    refused: 'Lo rechaza',
    unclear: 'Otra regla lo frenó',
    equal: 'Iguales en los 18 decimales.',
    exact: 'Nuestro límite es exacto, hasta la última unidad.',
    different: 'Son distintos. No confíes en nuestro número.',
    inconclusive: 'La respuesta no dice nada sobre la salud.',
    nothing: 'Este préstamo no deja nada que preguntarle al contrato.',
    when: (ledger, seconds) =>
      `Los dos son del ledger ${ledger}, y la respuesta tardó ${seconds} segundos.`,
    failed: 'El contrato no respondió',
    failedText: 'La red puede estar ocupada. Intenta de nuevo en unos segundos.',
  },

  practice: {
    title: 'Abre un préstamo con dinero de prueba',
    lead: 'Un préstamo real en la red de pruebas de Stellar, en los contratos de XOXNO o de Blend. El dinero es gratis y no vale nada. Los contratos y las firmas son reales.',
    xoxno: 'Te presta dólares a cambio de XLM, en una cuenta tuya.',
    blend: 'Te presta dólares a cambio de XLM, en su pool de prueba.',
    open: 'Abrir un préstamo de práctica',
    varial: 'Usar Varial',
    connect: 'Conectar Varial',
    key: 'Si no usas una billetera, este navegador crea una llave solo para practicar. Se queda aquí, y ni siquiera esta página puede leerla. Safer nunca la tiene.',
    working: 'Esperando a Stellar',
    signing: 'Esperando tu firma',
    stopped: 'Se detuvo a la mitad',
    steps: {
      fund: 'Recibir dinero de prueba',
      trust: 'Permitir que la cuenta tenga dólares',
      supply: 'Dejar 400 XLM como garantía',
      borrow: 'Pedir dólares, hasta una salud de 1.30',
    },
    owe: (health) => `Deber dólares, hasta una salud de ${health}`,
    copy: 'Practicar con una copia',
    copyTitle: (health) => `Abre una copia con salud ${health}`,
    copyLead:
      'Un préstamo en la red de pruebas de Stellar tan cerca de la liquidación como el real, en el mismo protocolo. Es más pequeño, con XLM y dólares que son gratis y no valen nada. El préstamo real no cambia.',
    copyNear: (real, copied) =>
      `El real está en ${real}, y ${copied} es lo más cercano que abrimos.`,
    see: 'Verlo en Stellar',
    inOne: 'O mira todo con un solo clic.',
    guide: 'El camino a un rescate',
    stops: {
      open: 'Abre uno',
      sign: 'Firma su red',
      steal: 'Intenta robar',
      fall: 'Hazlo caer',
      return: 'Devuelve',
    },
  },

  net: {
    title: 'Firma una red de seguridad',
    text: 'Un pago que firmas hoy y que espera. Si la salud baja de tu límite, cualquiera que lo tenga puede enviarlo, y solo puede pagar esta deuda.',
    notYours:
      'Solo quien abrió este préstamo puede firmar por él. Conecta esa billetera, o abre uno tuyo con dinero de prueba.',
    from: 'De dónde sale',
    fromWallet: 'Mi billetera',
    fromLoan: 'El mismo préstamo',
    fromLoanText: (asset) =>
      `La garantía en ${asset} paga la deuda en ${asset}, así que tu billetera puede estar vacía y no se vende nada. Si igual liquidan el préstamo, también puedes perder esa garantía. Si no vas a necesitar ese dinero de vuelta, pagar hoy ayuda más.`,
    fromLoanLeast:
      'XOXNO la rechaza si es muy pequeña para lo baja que esté la salud. Safer lo calcula antes de que firmes.',
    lacks: (paid) =>
      `Primero, tu préstamo tiene que tener eso como garantía. Agrega ${paid} desde tu billetera, y después firma.`,
    addReserve: 'Agregarlo al préstamo',
    lowest: (health) => `El protocolo la acepta mientras la salud esté por encima de ${health}.`,
    when: 'Pagar si la salud baja de',
    goal: 'Y volver a una salud de',
    lasts: 'Dura',
    tooClose:
      'Este está cerca. Con los precios de 2026 llegó tarde para algunos préstamos, sobre todo si nadie miraba por horas.',
    ifLess: 'Si para entonces la billetera tiene menos',
    half: 'Pagar la mitad',
    nothing: 'No pagar nada',
    how: 'Cómo paga',
    inOne: 'Todo de una vez',
    inTwo: 'En dos pasos',
    summaryOfTwo: (from, [limit, paid], [lower, rest]) =>
      `Si la salud baja de ${limit}, paga ${paid} ${from === 'loan' ? 'con garantía del préstamo' : 'desde tu billetera'}. Si aún así baja de ${lower}, paga ${rest} más. Cada paso es la mitad de la cantidad del plan.`,
    asksForTwo: (times) =>
      `Tu billetera te pedirá firmar ${times} veces. Cada paso lleva un número propio, así que cada uno paga una vez como mucho.`,
    second: 'Segundo paso',
    openSecond: 'Abrirlo solo',
    asks: (times) =>
      `Tu billetera te pedirá firmar ${times} veces. Todas llevan un solo número, así que solo una se puede usar.`,
    days: (count) => (count === 1 ? '1 día' : `${count} días`),
    summary: (from, limit, paid) =>
      `Si la salud baja de ${limit}, paga ${paid} ${from === 'loan' ? 'con garantía del préstamo' : 'desde tu billetera'}. Para elegir tú la cantidad, cámbiala en el plan.`,
    lifts: (health) =>
      `Enviada justo en tu límite, subiría la salud a ${health}. Después de una caída mayor, queda más abajo.`,
    liftsAll: 'Paga toda la deuda, así que no quedaría nada que liquidar.',
    atOnce: (health) =>
      `La salud es ${health} ahora, menor que ese límite, así que se enviaría apenas firmes.`,
    sign: 'Firmarla para después',
    onlyRepay: 'Una red de seguridad paga deuda. Elige Pagar en el plan para firmar una.',
    kept: 'Ábrela para vigilar',
    keptUsed: 'Ya se usó',
    keptLine: (limit, paid) => `Debajo de ${limit}, paga ${paid}`,

    onTestnet: 'Red de seguridad en testnet',
    looking: 'Mirando el préstamo',
    cannot: 'No pudimos mirar esta red de seguridad',
    waiting: 'Espera, y vigila',
    waitingText: (limit, paid, place) =>
      `Con esta página abierta mira cada 15 segundos. Si la salud baja de ${limit}, paga ${paid} a ${place}.`,
    sent: 'Pagó el préstamo',
    sentOffset: (paid, place) =>
      `La salud estaba debajo del límite, así que ${place} tomó ${paid} de la garantía y pagó la deuda con eso. De la billetera de quien debe no salió nada, y Safer no tiene ninguna llave.`,
    sentText: (paid, place) =>
      `La salud estaba debajo del límite, así que ${paid} pasaron de la billetera de quien debe a ${place}. Safer lo envió sin tener ninguna llave.`,
    calledOff: 'Canceló la liquidación',
    calledOffText: (paid, place) =>
      `Ya había empezado una liquidación en ${place}. La segunda firma pagó ${paid} y la canceló, todo a la vez.`,
    used: 'Ya se usó, o se canceló',
    usedText: 'Stellar acepta cada firma una sola vez, así que nadie puede enviarla de nuevo.',
    cancel: 'Cancelarla',
    cancelled: 'Cancelada',
    cancelledText:
      'Quien la firmó gastó el número de la firma, así que Stellar la rechaza, tenga quien tenga una copia.',
    expired: 'Venció',
    expiredText: 'Ya nadie puede enviarla. Quien debe puede firmar otra.',
    short: 'La billetera no tiene suficiente',
    shortText: (paid) =>
      `Pagaría ${paid}, y la billetera de quien debe tiene menos. Vuelve a servir cuando el dinero esté ahí.`,
    shortInLoan: 'El préstamo no tiene suficiente',
    shortInLoanText: (paid) =>
      `Pagaría ${paid} con garantía del préstamo. Ahora el préstamo tiene menos, o su salud es muy baja para que el protocolo la acepte.`,
    auction: 'Su liquidación ya empezó',
    auctionText:
      'Blend rechaza un pago simple mientras hay una liquidación abierta. Quien debe todavía puede pagar y cancelarla en una sola llamada, o firmar una red de seguridad nueva, que también sirve entonces.',
    forged: 'La firma no es para esto',
    forgedText: 'Alguien cambió algo en ella, así que Stellar la rechaza. Pide la original.',
    refused: 'El protocolo no la aceptaría ahora',
    refusedText: 'El préstamo pudo cambiar desde que se firmó. Quien debe puede firmar otra.',
    tries: {
      fall: {
        title: 'Mírala funcionar',
        text: 'Nadie puede mover un precio en la red de pruebas. Así que saca garantía de tu préstamo hasta que la salud baje de tu límite, y mira qué pasa aquí.',
        button: 'Hazla bajar',
        busy: 'Sacando garantía',
      },
      settle: {
        title: '¿Terminaste? Devuelve el dinero de prueba',
        text: 'Los mercados de prueba prestan una cantidad limitada, y la comparte todo el que practica. Esto paga tu préstamo con lo que queda en tu billetera de práctica.',
        button: 'Pagar el resto',
        busy: 'Pagando',
      },
    },
    settled: 'Devolviste el dinero de prueba. Gracias.',
    seeFall: 'Ver la caída',
    healthNow: 'Salud ahora',
    before: (health) => `era ${health}`,
    limit: 'Tu límite',
    limitNote: 'paga por debajo de esto',
    pays: 'Paga',
    paysNote: 'una vez, y nada más',
    paysOr: (less) => `o ${less} si la billetera tiene menos`,
    paidLess: 'la billetera tenía menos que todo',
    holdsLess: (less) => `La billetera tiene menos que eso ahora, así que hoy pagaría ${less}.`,
    lastsNote: 'lo fija la firma',
    liquidation: 'Liquidación',
    seeTransaction: 'Ver la transacción',
    seeLoan: 'Ver el préstamo',
    renew: 'Firmar otra igual',
    renewSoon:
      'Esta termina pronto. Puedes firmar otra con el mismo límite y monto. Las dos podrían pagar hasta que esta termine, a menos que la canceles.',
    lookNow: 'Mirar ahora',
    watching: (ago) =>
      `Miró ${ago ?? 'justo ahora'}. Deja esta página abierta, o déjasela a alguien.`,
    can: 'Qué puede hacer quien la tenga',
    allowed: 'Qué permitía la firma',
    promises: [
      [
        'Pagar esta deuda',
        'Esa cantidad, a ese préstamo, desde la billetera de quien debe. Una vez.',
      ],
      ['Nada más', 'No puede sacar dinero, pedir prestado ni cambiar el préstamo.'],
      ['Hasta que la canceles', 'Solo tú puedes, y entonces ninguna copia sirve.'],
      [
        'Enviarla antes',
        'Stellar revisa el pago y no tu salud, así que el límite es una promesa de quien vigila.',
      ],
    ],
    offsetPromise: [
      'Pagar esta deuda',
      'Esa cantidad, a ese préstamo, con garantía del mismo activo que ya está ahí. Una vez.',
    ],
    bothTimes: [
      'También en una liquidación',
      'Una de las firmas paga y la cancela. Todas llevan un solo número, así que solo una se puede usar.',
    ],
    lessToo: [
      'Pagar menos, si hay menos',
      'También firmaste la mitad de la cantidad. Safer la envía solo si la billetera no puede pagar todo. Quien las tenga podría enviar cualquiera.',
    ],
    misuse: {
      title: 'Intenta robar con ella',
      text: 'Quien tiene esta página tiene la firma. Así que ponla en otras llamadas y mira qué dice Stellar. No se envía nada.',
      button: 'Intentar robar',
      busy: 'Preguntando a Stellar',
      again: 'Intentar otra vez',
      tries: {
        'as signed': 'Enviarla como se firmó',
        steal: 'Mandar el dinero a otra billetera',
        'take out': 'Sacar la garantía',
        'pay more': 'Pagar el doble',
      },
      taken: 'Stellar la aceptaría. Es lo único que la firma permite.',
      refused: 'Rechazada. La firma no es para esto.',
      otherwise: 'Rechazada por otra razón. Esto dijo Stellar:',
    },
    happened: 'Qué acaba de pasar',
    story: (health, limit, place, fell, from) => [
      ['Quien debe firmó', 'Un solo pago, y nada más. La llave se quedó en sus manos.'],
      ...(fell ? [['La salud bajó', 'Quien debe sacó garantía, y no firmó nada más.']] : []),
      [
        'Safer miró',
        `La salud era ${health}, menor que ${limit}, así que envió la firma y pagó la comisión.`,
      ],
      [
        'Stellar la revisó',
        `La firma permitía ese pago, así que ${place} lo tomó de la ${from === 'loan' ? 'garantía' : 'billetera'}.`,
      ],
    ],
    share: 'Déjasela a alguien',
    shareText:
      'Dale la dirección de esta página a quien vaya a vigilar contigo. Cuenta la primera persona que la envíe, y se paga una sola vez.',
    copy: 'Copiar la dirección',
    copyCommand: 'Copiar el comando',
    copied: 'Copiado',
    command: 'O deja una computadora vigilando:',

    teaser: 'Firma un pago que te espera',
    teaserText:
      'Una red de seguridad paga tu deuda si la salud baja de tu límite, y tú conservas el préstamo y las llaves. Por ahora solo funciona en la red de pruebas, con dinero que no vale nada.',
  },

  problems: {
    invalid: ['Eso no puede estar bien', 'Algo está dañado o incompleto.'],
    busy: [
      'Hay demasiadas personas a la vez',
      'No se hizo nada. Intenta de nuevo en unos segundos.',
    ],
    unreachable: [
      'Perdimos la red de pruebas a la mitad',
      'No sabemos si se hizo. Lee el préstamo otra vez antes de volver a intentar.',
    ],
    refused: ['Stellar o el protocolo dijo que no', 'No se pagó nada. Esto fue lo que dijo:'],
    'no-keys': [
      'Este navegador no puede crear una llave',
      'Puede ser muy viejo, o estar en una ventana privada. Prueba con otro, o usa Varial.',
    ],
    'no-varial': [
      'Varial no respondió',
      'Instala su extensión, o abre un préstamo de práctica sin billetera.',
    ],
    'wrong-network': ['Varial está en otra red', 'Elige Test Net en Varial e intenta de nuevo.'],
    rejected: ['No la firmaste', 'No se envió nada.'],
  },

  history: {
    often: (fall, [week, weeks], [month, months]) =>
      `En 2026, XLM cayó ${fall} o más en la semana siguiente a ${week} de ${weeks} días, y en las cuatro semanas siguientes a ${month} de ${months}.`,
    never: (fall) => `En 2026, XLM nunca cayó ${fall} en cuatro semanas.`,
    next: 'Otro año puede ser distinto.',
    how: 'Cómo lo contamos',
  },

  interest: {
    alone: (time) =>
      `Si ningún precio se moviera, solo el interés llevaría este préstamo a liquidación en ${time}.`,
    never:
      'Si ningún precio se moviera, solo el interés no llevaría este préstamo a liquidación en cinco años.',
    rates: (debt, collateral) =>
      `Con las tasas de ahora, un año le suma ${debt} a la deuda y ${collateral} a la garantía. Cambian todo el tiempo.`,
    days: (count) => (count === 1 ? 'un día, más o menos' : `unos ${count} días`),
    months: (count) => `unos ${count} meses`,
    years: (count) => `unos ${count} años`,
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

  foot: 'En mainnet Safer solo lee. No tiene llaves y no puede prometer que evitará una liquidación. Lo que firma, lo firma en testnet.',
};
