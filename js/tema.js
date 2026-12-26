// Aplica o tema escolhido antes de desenhar a tela, para não piscar ao abrir.
try { document.documentElement.dataset.tema = localStorage.getItem('minha-biblioteca-tema') || 'auto'; } catch { /* segue o tema do aparelho */ }
