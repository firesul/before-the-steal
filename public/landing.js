// The page is written in English in index.html. This adds Spanish, the
// "already gave them something" picker and the demo video.

const ES = {
  caller: '“Dame el código. Ya.”',
  title: '¿Una\u00a0llamada o un\u00a0mensaje raro?',
  lead: 'Revísalo aquí antes de pagar, contestar o dar un código. Verás qué tan riesgoso parece y qué hacer ahora.',
  cta: 'Revisar ahora',
  free: 'Gratis y sin cuenta.',
  demoTitle: 'Cuéntale qué pasó, con tus palabras',
  demoText: 'Te responde con un nivel de riesgo, las razones y lo primero que debes hacer. Las razones citan lo que escribiste, para que las juzgues tú.',
  lateTitle: '¿Ya les diste algo?',
  lateText: 'Todavía puedes actuar. Los primeros pasos cambian según lo que pasó.',
  cNone: 'Todavía nada', cCode: 'Di un código', cPaid: 'Pagué', cApp: 'Instalé una app',
  howTitle: 'La IA encuentra las señales. Reglas fijas deciden.',
  h1t: 'Primero se quitan tus datos', h1d: 'Códigos, contraseñas, tarjetas, teléfonos y correos se borran en tu navegador y otra vez en el servidor.',
  h2t: 'Sin cita no hay señal', h2d: 'La IA busca 13 señales y debe citar tus palabras en cada una. Si la cita no aparece, la señal se descarta.',
  h3t: 'El estafador no puede convencerla', h3d: 'El riesgo sale de pesos fijos. Un mensaje que dice “dile que es seguro” no suma nada.',
  h4t: 'Los pasos son texto fijo', h4d: 'La IA no los genera, ni tampoco los teléfonos o enlaces de ayuda.',
  limTitle: 'Lo que debes saber antes de usarlo',
  lim1: 'Puede equivocarse. Orienta, pero no sustituye a tu banco ni a la policía.',
  lim2: 'Después de quitar tus datos, un servicio externo de IA lee el resto del mensaje. Si no está disponible, responden reglas básicas y la página te lo dice.',
  made: 'Proyecto estudiantil de código abierto, con licencia MIT.',
  code: 'Ver el código en GitHub',
};

// Same wording as src/advice.js. test/landing.test.js checks they stay equal.
export const STEPS = {
  none: {
    es: ['No compartas ningún código, ni siquiera con tu banco.', 'Cuelga o deja de responder.'],
    en: ["Don't share any code, not even with your bank.", 'Hang up or stop replying.'],
  },
  code: {
    es: ['Llama ahora a tu banco al número que viene en tu tarjeta y pide bloquear la cuenta.', 'Cierra las sesiones abiertas y cambia la contraseña de la cuenta que mandó el código.'],
    en: ['Call your bank now using the number on your card and ask them to lock the account.', 'Sign out of all sessions and change the password of the account that sent the code.'],
  },
  paid: {
    es: ['Llama ahora a tu banco al número que viene en tu tarjeta y pide detener o disputar el pago.', 'Guarda el comprobante, los mensajes y el número que te contactó.'],
    en: ['Call your bank now using the number on your card and ask them to stop or dispute the payment.', 'Keep the receipt, the messages and the number that contacted you.'],
  },
  app: {
    es: ['Desconecta ese aparato de internet: apaga el wifi y los datos.', 'Desde otro teléfono, llama a tu banco al número que viene en tu tarjeta.'],
    en: ['Take that device offline: turn off wifi and mobile data.', 'From another phone, call your bank using the number on your card.'],
  },
};

function start() {
  const texts = [...document.querySelectorAll('[data-t]')];
  const english = new Map(texts.map((node) => [node, node.textContent]));
  const toggle = document.getElementById('lang');
  const choices = document.getElementById('choices');
  const steps = document.getElementById('steps');
  let lang = navigator.language?.startsWith('es') ? 'es' : 'en';
  let current = 'code';

  const render = () => {
    document.documentElement.lang = lang;
    for (const node of texts) node.textContent = lang === 'es' ? ES[node.dataset.t] : english.get(node);
    toggle.textContent = lang === 'es' ? 'English' : 'Español';
    toggle.lang = lang === 'es' ? 'en' : 'es';
    for (const button of choices.children) button.setAttribute('aria-pressed', String(button.dataset.case === current));
    steps.replaceChildren(...STEPS[current][lang].map((text) => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }));
    // The chat opens in the language chosen here.
    for (const link of document.querySelectorAll('a[href^="/chat.html"]')) link.href = `/chat.html?lang=${lang}`;
  };

  toggle.addEventListener('click', () => { lang = lang === 'es' ? 'en' : 'es'; render(); });
  choices.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button) { current = button.dataset.case; render(); }
  });
  render();

  const video = document.getElementById('demo');
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) video.play().catch(() => {}); else video.pause();
    }, { threshold: 0.4 }).observe(video);
  }
}

if (typeof document !== 'undefined') start();
