// Sugere o gênero a partir da sinopse, por palavras que costumam aparecer em cada tipo de livro.
// É uma estimativa: a tela sempre mostra como "sugerido", e a pessoa pode corrigir.
import { semAcento } from './logica.js';

// [gênero, é ficção?, pistas fortes (3 pontos), pistas leves (1 ponto)] – sem acento; valem como início de palavra.
const PISTAS = [
  ['Crime real', false, 'crimes reais|casos reais|caso real|true crime|psiquiatra forense|psiquiatria forense|forensic psychiat|serial killers|assassinos em serie|homicidas', 'assassin|crime|criminos|homicid|murder|forense|forensic'],
  ['Mistério e policial', true, 'detetive|detective|inspetor|inspector|quem matou|investigacao de um assassinato|whodunit|romance policial', 'assassinat|assassin|crime|misterio|mystery|investiga|suspeit|suspect|policia|police|murder|desaparec'],
  ['Suspense', true, 'suspense|thriller|conspiracao|conspiracy|reviravolta', 'perseguid|segredo|secret|perigo|danger|sequestr|desaparec|ameaca|obsess'],
  ['Terror', true, 'terror|horror|assombrad|haunted|demonio|vampir|possuid', 'macabr|sobrenatural|supernatural|pesadelo|fantasma|sinistr|maldic'],
  ['Ficção científica', true, 'ficcao cientifica|science fiction|distop|dystop|alienigena|extraterrestre|espaconave|spaceship|viagem no tempo|inteligencia artificial domin', 'futuro|galax|planeta|robo|androide|tecnologia|totalitar|colonia'],
  ['Fantasia', true, 'fantasia|fantasy|magos?\\b|bruxo|bruxa|wizard|witch|dragoes|dragao|dragon|elfos|feitic|hobbit|reino magico', 'magi[ac]|reino|kingdom|espada|profecia|prophecy|lend[aá]|criatura|feiticeir|anel'],
  ['Romance histórico', true, 'romance historico|historical novel|historical fiction', 'seculo|century|segunda guerra|world war|imperio|escravid|escravo|nazista|corte'],
  ['Romance', true, 'romance|apaixon|fall in love|falls in love|historia de amor|love story|novel\\b', 'amor|love|paixao|casamento|marriage|familia|family|coracao|heart|irmas|ciume|adulterio|personagens?'],
  ['Infantil e juvenil', true, 'literatura infantil|livro infantil|para criancas|picture book|juvenil', 'crianca|menino|menina|children|escola|principe|bichinho|travess'],
  ['Contos', true, 'contos|short stories|coletanea de historias', 'narrativas curtas'],
  ['Crônicas', true, 'cronicas', 'cotidiano'],
  ['Poesia', true, 'poemas|poesia|poems|poetry|versos', 'poeta|poet\\b'],
  ['Quadrinhos', true, 'quadrinhos|graphic novel|manga\\b|comics', 'ilustrad'],
  ['Autoajuda', false, 'autoajuda|self-help|habitos|habits|desenvolvimento pessoal|metodo comprovado|proven framework|autoestima|transforme sua vida|mude sua vida', 'produtiv|motiva|objetivos|goals|sucesso|success|passo a passo|estrategias praticas|mindset|melhorar|improv|felicidade|voce vai aprender'],
  ['Negócios e economia', false, 'empreended|entrepreneur|startup|investimento|investidor|investing|financas|lideranca|leadership|gestao|economista|enriquec', 'negocio|business|empresa|company|companies|mercado|dinheiro|money|econom|vendas|marketing'],
  ['Psicologia', false, 'psicolog|psycholog|psicanal|psiquiatr|neurocien|terapeuta', 'mente|mind\\b|emoc|comportamento|behavior|cerebro|brain|trauma|ansiedade|transtorno|pensa'],
  ['Biografia e memórias', false, 'biografia|biography|autobiograf|memoir|livro de memorias|suas memorias|diario de', 'trajetoria|infancia|vida de|life of|depoimento|nasceu|relato|conta sua'],
  ['História', false, 'historiador|historian|historia da humanidade|history of|historia do brasil|historia da|historia do mundo', 'civiliza|humanidade|humankind|imperio|seculo|guerra|revolucao|documentos|arqueolog|especie'],
  ['Filosofia', false, 'filosof|philosoph|estoic|stoic|etica\\b', 'pensador|virtude|existencia|razao|sabedoria|wisdom'],
  ['Religião e espiritualidade', false, 'espiritualidade|spirituality|evangelh|gospel|biblia|teolog|jesus|budis', 'deus|god\\b|fe\\b|faith|oracao|prayer|igreja|alma|crist'],
  ['Ciência', false, 'cientista|scientist|fisica quantica|astrofisic|biologia|evolucao das especies|cosmolog|divulgacao cientifica', 'ciencia|science|universo|universe|teoria|descobert|pesquisa|genes?\\b|especie|cosmos|big bang'],
  ['Política', false, 'ciencia politica|democracia|democracy|geopolit|governo|partido politico', 'politic|poder|estado|direita|esquerda|eleic'],
  ['Saúde', false, 'alimentacao saudavel|nutric|medicina|qualidade de vida|doencas', 'saude|health|corpo|sono|dieta|medic|exercicio'],
  ['Culinária', false, 'receitas|recipes|culinaria|cookbook|gastronom', 'cozinha|ingredientes|chef'],
  ['Educação', false, 'pedagog|educador|sala de aula|ensino', 'professor|aluno|aprendizagem|escola'],
  ['Direito', false, 'direito constitucional|direito penal|direito civil|jurisprudencia|jurista', 'juridic|lei\\b|leis\\b|tribunal'],
  ['Viagem', false, 'guia de viagem|travel guide|diario de viagem', 'viajante|roteiro|destino turistico'],
].map(([g, f, a, b]) => ({ g, f, forte: new RegExp(`(?:^|[^a-z])(?:${a})`, 'g'), leve: new RegExp(`(?:^|[^a-z])(?:${b})`, 'g') }));

export const FICCAO = new Set(PISTAS.filter((p) => p.f).map((p) => p.g));
/** O gênero basta para saber se é ficção? Poesia, quadrinhos e afins ficam sem resposta. */
export function tipoDoGenero(g) {
  if (['Poesia', 'Quadrinhos', 'Infantil e juvenil', 'Crônicas', 'Teatro'].includes(g)) return '';
  const p = PISTAS.find((x) => x.g === g);
  return p ? (p.f ? 'ficcao' : 'nao-ficcao') : '';
}
// Categorias que muitas vezes vêm de uma adaptação do livro, e não do livro em si: pesam menos.
const ADAPTAVEIS = new Set(['Quadrinhos', 'Infantil e juvenil']);
const distintas = (t, re) => new Set([...t.matchAll(re)].map((m) => m[0].replace(/^[^a-z]/, ''))).size;

/** votos: { gênero: quantas categorias de leitores e bibliotecas apontam para ele }. */
export function sugerirGenero(titulo, sinopse, tipo = '', votos = {}) {
  const s = semAcento(sinopse), t = semAcento(titulo);
  if (s.length < 40 && !Object.keys(votos).length) return ''; // sem sinopse nem categorias não há base
  let melhor = '', max = 1;
  for (const p of PISTAS) {
    if ((tipo === 'ficcao' && !p.f) || (tipo === 'nao-ficcao' && p.f)) continue;
    const n = 3 * distintas(s, p.forte) + distintas(s, p.leve) + 1.5 * (distintas(t, p.forte) + distintas(t, p.leve)) + (ADAPTAVEIS.has(p.g) ? 1 : 3) * Math.min(2, votos[p.g] || 0);
    if (n > max) { max = n; melhor = p.g; }
  }
  return melhor || (tipo === 'ficcao' ? 'Romance' : '');
}
