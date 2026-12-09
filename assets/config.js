// Toada — a configuração do app (DEC-128). No repositório, vazia: o endereço da API nunca fica escrito aqui (o
// repositório é público). A Action "Publicar o site" (.github/workflows/publicar-site.yml) troca esta linha, na
// publicação, pelo endereço do segredo N8N_URL e pelo Client ID da Polar (o segredo POLAR_CLIENT_ID, DEC-253). Sem endereço (protótipo, teste local), o app não chama a API.
window.TOADA_CONFIG = Object.freeze({ api: '', polar: '' });
