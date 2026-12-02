/* Esquemas: aba 1 (Sala de equipamentos, mesmas células do template Vertis) e aba 3 (checklist DAS) */
(function () {
  // t: tx (texto), ta (texto longo), yn (SIM/NÃO em duas células), cb (caixa única), ynt (Sim/Não em texto)
  // c: célula(s) no template  |  yn: [célulaSIM, célulaNÃO]
  const S = [];
  const sec = (title, fields) => S.push({ title, fields });

  sec('Sala de equipamentos (HBTS)', [
    { k: 'ar_out', t: 'cb', c: 'F8', l: 'Outdoor', g: 'Qual o tipo de área?' },
    { k: 'ar_in', t: 'cb', c: 'H8', l: 'Indoor' },
    { k: 'ar_sala', t: 'cb', c: 'J8', l: 'Sala' },
    { k: 'loc', t: 'tx', c: 'C9', l: 'Qual a localização?' },
    { k: 'area', t: 'tx', c: 'C10', l: 'Área (m²)' },
    { k: 'atende', t: 'yn', c: ['I10', 'J10'], l: 'Atende todas as operadoras?' },
    { k: 'pe', t: 'tx', c: 'C11', l: 'Pé direito da sala?' },
    { k: 'lim', t: 'yn', c: ['G11', 'H11'], l: 'Limitação de altura?' },
    { k: 'lim_q', t: 'tx', c: 'J11', l: 'Limitação: quanto?' },
    { k: 'laudo', t: 'yn', c: ['D12', 'E12'], l: 'Necessita laudo estrutural?' },
    { k: 'ilum', t: 'yn', c: ['I12', 'J12'], l: 'Possui iluminação?' },
    { k: 'fech', t: 'yn', c: ['D13', 'E13'], l: 'Necessita de fechamento?' },
    { k: 'fech_t', t: 'tx', c: 'G13', l: 'Fechamento: tipo' },
    { k: 'v_nat', t: 'cb', c: 'E14', l: 'Ventilação natural', g: 'Necessita de ventilação?' },
    { k: 'v_for', t: 'cb', c: 'G14', l: 'Ventilação forçada' },
    { k: 'v_ac', t: 'cb', c: 'J14', l: 'Ar-condicionado' },
    { k: 'inc', t: 'yn', c: ['E15', 'F15'], l: 'Existe sistema de combate a incêndio?' },
    { k: 'inc_t', t: 'tx', c: 'H15', l: 'Incêndio: tipo' },
    { k: 'restr', t: 'yn', c: ['D16', 'E16'], l: 'Existem restrições de acesso?' },
    { k: 'restr_q', t: 'tx', c: 'G16', l: 'Restrições: quais?' },
    { k: 'obs1', t: 'ta', c: 'C17', l: 'Observações (sala)' },
  ]);
  sec('Infraestrutura', [
    { k: 'shaft', t: 'yn', c: ['E21', 'F21'], l: 'Shaft próximo à sala de equipamentos?' },
    { k: 'shaft_d', t: 'tx', c: 'I21', l: 'Shaft: distância' },
    { k: 'c158', t: 'yn', c: ['E22', 'F22'], l: 'É possível passar cabos de 1 5/8"?' },
    { k: 'c158_q', t: 'tx', c: 'I22', l: 'Cabos 1 5/8": quantos?' },
    { k: 'infra', t: 'yn', c: ['E23', 'F23'], l: 'Existe infraestrutura disponível?' },
    { k: 'infra_t', t: 'tx', c: 'H23', l: 'Infra disponível: tipo' },
    { k: 'infra_n', t: 'yn', c: ['E24', 'F24'], l: 'É necessária instalação de infra no shaft?' },
    { k: 'infra_nt', t: 'tx', c: 'H24', l: 'Infra no shaft: tipo' },
    { k: 'galer', t: 'yn', c: ['D25', 'E25'], l: 'Existem galerias técnicas?' },
    { k: 'mall', t: 'yn', c: ['I25', 'J25'], l: 'Existe acesso técnico no mall?' },
    { k: 'rest_i', t: 'tx', c: 'D26', l: 'Restrições de instalação?' },
    { k: 'obs2', t: 'ta', c: 'C27', l: 'Observações (infraestrutura)' },
  ]);
  sec('Energia', [
    { k: 'en_pt', t: 'yn', c: ['E33', 'F33'], l: 'Foi definido ponto de energia?' },
    { k: 'en_d', t: 'tx', c: 'I33', l: 'Energia: distância' },
    { k: 'v220', t: 'cb', c: 'E34', l: 'Trifásica 220 V', g: 'Tensão trifásica disponível:' },
    { k: 'v380', t: 'cb', c: 'G34', l: 'Trifásica 380 V' },
    { k: 'v_out', t: 'tx', c: 'I34', l: 'Outra tensão' },
    { k: 'carga', t: 'ynt', c: 'C35', l: 'Carga disponível?' },
    { k: 'en_ponto', t: 'yn', c: ['I35', 'J35'], l: '{LOC} fornece ponto até a sala?' },
    { k: 'relog', t: 'yn', c: ['E36', 'F36'], l: '{LOC} fornece relógio de medição?' },
    { k: 'relog_q', t: 'tx', c: 'I36', l: 'Relógios: quantos?' },
    { k: 'obs3', t: 'ta', c: 'C37', l: 'Observações (energia)' },
  ]);
  sec('Transmissão', [
    { k: 'rua', t: 'yn', c: ['E42', 'F42'], l: 'Encaminhamento direto para rua?' },
    { k: 'rua_d', t: 'tx', c: 'I42', l: 'Rua: distância' },
    { k: 'ant', t: 'yn', c: ['E43', 'F43'], l: 'Possui antenário?' },
    { k: 'ant_d', t: 'tx', c: 'I43', l: 'Antenário: distância' },
    { k: 'ant_l', t: 'yn', c: ['E44', 'F44'], l: 'Antenário necessita laudo estrutural?' },
    { k: 'obs4', t: 'ta', c: 'C45', l: 'Observações (transmissão)' },
  ]);
  sec('Áreas de cobertura', [
    { k: 'lj_claro', t: 'cb', c: 'C54', l: 'Loja Claro', g: 'Áreas de cobertura (marque as vistoriadas)' },
    { k: 'lj_oi', t: 'cb', c: 'F54', l: 'Loja Oi' },
    { k: 'lj_nextel', t: 'cb', c: 'J54', l: 'Loja Nextel' },
    { k: 'lj_vivo', t: 'cb', c: 'C55', l: 'Loja Vivo' },
    { k: 'lj_tim', t: 'cb', c: 'F55', l: 'Loja Tim' },
    { k: 'lj_anc', t: 'cb', c: 'J55', l: 'Lojas âncoras' },
    { k: 'adm', t: 'cb', c: 'C56', l: 'Administração' },
    { k: 'seg', t: 'cb', c: 'F56', l: 'Segurança' },
    { k: 'man', t: 'cb', c: 'J56', l: 'Manutenção' },
    { k: 'out1', t: 'tx', c: 'B57', l: 'Outros (1)' },
    { k: 'out2', t: 'tx', c: 'G57', l: 'Outros (2)' },
    { k: 'obs5', t: 'ta', c: 'C58', l: 'Observações (áreas de cobertura)' },
  ]);
  sec('Solução outdoor', [
    { k: 'tel', t: 'cb', c: 'G63', l: 'Cobertura: telhado', g: 'Tipo de cobertura predominante' },
    { k: 'laje', t: 'cb', c: 'I63', l: 'Cobertura: laje' },
    { k: 'corr', t: 'cb', c: 'H64', l: 'Acesso: corredor técnico', g: 'Via de acesso para trânsito na cobertura' },
    { k: 'pass', t: 'cb', c: 'J64', l: 'Acesso: passarela' },
    { k: 'obs6', t: 'ta', c: 'C65', l: 'Observações (outdoor)' },
  ]);
  window.SALA_SCHEMA = S;

  // Rótulos do template que dependem do tipo de local (Shopping/Hospital…)
  window.SALA_LABEL_CELLS = { E35: 'Shopping fornece ponto até a sala?', A36: 'Shopping fornece relógio de medição?', F25: 'Existe acesso técnico no mall?' };

  // ---------- Checklist DAS (aba 3) ----------
  const G = [
    { id: 'hbts', t: 'Definição do local do HBTS', items: [
      'Área disponível de 40 a 50 m² para os equipamentos',
      'Opção 1 de local identificada (para validação)',
      'Opção 2 de local identificada (para validação)',
      'Local autorizado pelo hospital / administração',
      'Próximo à subestação de energia',
      'Acesso para entrada de equipamentos (porta, elevador, carga)',
      'Piso com capacidade de carga (laudo estrutural necessário?)',
      'Ventilação / climatização existente ou possível',
      'Iluminação e tomadas existentes',
      'Segurança e controle de acesso (24 h / chave)',
    ] },
    { id: 'gps', t: 'Antena GPS', items: [
      'Local a no máximo 100 m do HBTS',
      'Local com visada adequada ao GPS (ver obs. do documento Vértis)',
      'Caminho de cabo do GPS até o HBTS definido',
      'Fixação possível (mastro, parede, laje)',
    ] },
    { id: 'mw', t: 'Antena MW (600 mm) e rooftop', items: [
      'Rooftop acessível',
      'Espaço para antena MW 600 mm',
      'Estrutura / mastro existente ou necessário',
      'Linha de visada para o ponto remoto',
      'Encaminhamento de cabos até o rooftop dentro do empreendimento',
      'Laudo estrutural necessário',
    ] },
    { id: 'energia', t: 'Energia (máx. 20 kVA)', items: [
      'Derivação a partir da subestação do hospital possível',
      'Tensão disponível (220 V / 380 V trifásica)',
      'Disponibilidade de 20 kVA',
      'Local para relógio medidor da concessionária (se não autorizada a subestação)',
      'Distância do ponto de energia até o HBTS',
      'Quadro / disjuntor disponível',
      'Aterramento / barra existente próximo ao HBTS',
    ] },
    { id: 'fo', t: 'Fibra óptica e entrada da operadora', items: [
      'Entrada de fibra óptica identificada (DG / sala técnica)',
      'Origem da FO na rua identificada',
      'Local para caixa de FO tipo R2 (Vivo) na rua',
      'Caminho da FO até o HBTS definido',
    ] },
    { id: 'cabos', t: 'Passagem de cabos – andares inferiores', items: [
      'Eletrocalhas existentes',
      'Eletrocalhas existentes podem ser utilizadas',
      'Necessário instalar nova infra até os shafts',
      'Locais definidos para novas eletrocalhas',
      'Shafts de passagem de cabos identificados',
      'Passagem de cabos 1 5/8" / 1/2" possível',
      'Furos em lajes / selagem corta-fogo necessários',
    ] },
    { id: 'cabos_sup', t: 'Passagem de cabos – andares superiores / forro', items: [
      'Infra existente com espaço disponível',
      'Infra existente pode ser utilizada',
      'Instalar perfilados, tirantes ou eletrocalhas no forro',
      'Altura / acesso ao forro adequados',
      'Restrição de horário para trabalho em forro (UTI, centro cirúrgico, etc.)',
    ] },
    { id: 'sd', t: 'Setores deslocados (SD / EU) – previstos 4x', items: [
      'Local para mini-rack 300x600x500 mm (A x L x P) – SD 1',
      'Local para mini-rack 300x600x500 mm – SD 2',
      'Local para mini-rack 300x600x500 mm – SD 3',
      'Local para mini-rack 300x600x500 mm – SD 4',
      'Dentro do shaft ou sala próxima, fixação em parede',
      'Fácil acesso para manutenção',
      'Energia disponível próxima aos SD',
    ] },
    { id: 'ant', t: 'Locais sugeridos de antenas', items: [
      'Pontos de antena indicados nas plantas',
      'Áreas com forro acessível',
      'Pé-direito / altura de fixação adequados',
      'Áreas críticas (UTI, CC, internação, ambulatório, estacionamento) cobertas',
      'Elevadores e escadas consideradas',
    ] },
    { id: 'interf', t: 'Áreas com possível interferência', items: [
      'Ressonância magnética',
      'Raio-X / tomografia',
      'Radioterapia / medicina nuclear',
      'Salas blindadas (chumbo / gaiola de Faraday)',
      'Equipamentos médicos sensíveis (restrições do hospital)',
    ] },
    { id: 'aterr', t: 'Aterramento e proteção', items: [
      'Barra de aterramento existente',
      'Malha de aterramento no HBTS',
      'SPDA existente (rooftop / antena MW)',
    ] },
    { id: 'acesso', t: 'Acesso, segurança e restrições hospitalares', items: [
      'Acesso somente acompanhado',
      'Horário permitido para instalação',
      'Controle de infecção / EPI específico',
      'Documentação / integração de segurança exigida',
      'Restrições de obra (poeira, ruído, corte de energia)',
    ] },
  ];
  window.DAS_GROUPS = G;
})();
