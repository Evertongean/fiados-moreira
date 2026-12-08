# Segurança e dependências

## Política

- Segredos, tokens, chaves privadas, bancos locais e dados pessoais reais não são versionados.
- O aplicativo não deve exigir credenciais ou variáveis de ambiente para funcionar.
- Dependências devem ser verificadas na documentação oficial e auditadas após instalação/atualização.
- Correções automáticas com breaking changes não são aplicadas sem análise.

Vulnerabilidades devem ser avaliadas por alcance, explorabilidade e correção compatível. Uma exceção temporária precisa registrar origem, impacto e condição de revisão.

## Backup local

O formato `.fmbak` usa [Noble Ciphers](https://github.com/paulmillr/noble-ciphers/tree/1.3.0) e [Noble Hashes](https://github.com/paulmillr/noble-hashes/tree/1.8.0) para AES-256-GCM e PBKDF2-HMAC-SHA-256. São bibliotecas JavaScript auditadas e a codificação UTF-8 usa as APIs do Hermes no Expo SDK 58. A importação usa o [Expo DocumentPicker compatível com o SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/document-picker/). Consulte [Backup e restauração](BACKUP.md) para o modelo de recuperação e o limite de tamanho.

O Prompt 19 usa um módulo Expo local para ler com limite e verificar gravações pelos fluxos do `ContentResolver`. O diálogo de salvamento concede acesso ao documento retornado. O `base64-js` converte os bytes criptografados entre o módulo e o JavaScript. A derivação da chave e o formato criptográfico do Prompt 18 continuam compatíveis. [Módulos Expo locais](https://docs.expo.dev/modules/get-started/) · [Storage Access Framework](https://developer.android.com/training/data-storage/shared/documents-files).

Após a atualização dos patches do SDK 58, `npm audit --omit=dev` reportou 20 alertas moderados nas cadeias de tooling já documentadas, sem alertas altos ou críticos e sem ocorrências nos pacotes de backup.

## Exceções transitivas — revisão de 2026-11-25

`npm audit --omit=dev` reportou 20 entradas moderadas e nenhuma vulnerabilidade alta ou crítica. O relatório inclui duas cadeias de tooling:

- `minimatch` por `@expo/fingerprint`, dentro do Expo SDK 58 (`GHSA-g3hv-75wg-m249`).
- `glob`/`minimatch` pela cadeia do Jest 30 e suas ferramentas de cobertura (`GHSA-3g3m-2fjr-6pw4` e `GHSA-g3hv-75wg-m249`). Embora Jest esteja em `devDependencies`, o npm mantém essa cadeia no relatório `--omit=dev` por suas relações de dependência/peer no lockfile.

Os achados exigem que uma aplicação forneça padrões glob hostis ao tooling para explorar consumo de recursos ou travessia após timeout. O aplicativo não expõe Expo Fingerprint, Jest, Glob ou Minimatch a entradas de usuários em runtime.

- O mantenedor do Expo [avaliou o caso do SDK 58](https://github.com/expo/expo/issues/52735) como tooling local que não integra o bundle de produção do aplicativo e não recebe padrões de usuários do Fiados Moreira.
- A correção sugerida para a cadeia Expo faria downgrade para Expo 52, incompatível com a fundação atual.
- A correção sugerida para a cadeia de testes faria downgrade para Jest 29, incompatível com a matriz oficial do Expo SDK 58/Jest 30 adotada pelo projeto.
- Forçar versões major por `overrides` pode quebrar consumidores de APIs removidas e não foi aplicado.

Decisão: aceitar temporariamente o risco residual de tooling. Revisar em toda atualização patch do Expo SDK 58, Jest 30 e `jest-expo`, removendo a exceção quando as cadeias oficiais resolverem versões corrigidas. Não executar `npm audit fix --force` para esses achados.

A revisão após adicionar React Hook Form, o resolver Zod e declarar `expo-asset` diretamente manteve exatamente os mesmos 20 avisos moderados nas cadeias de tooling descritas acima; não surgiu alerta runtime atribuível às novas dependências.

A revisão após adicionar `expo-notifications` 58.1.10 também manteve 20 avisos moderados, nenhum alto ou crítico, nas mesmas cadeias de tooling. A permissão é solicitada apenas por ação contextual; o conteúdo do sistema oculta cliente, serviço e valores por padrão.

A revisão de 2026-11-27 após adicionar `expo-file-system` 58.0.15 e `expo-sharing` 58.0.24 manteve os mesmos 20 avisos moderados, sem achados altos ou críticos e sem cadeia atribuível aos novos módulos. Arquivos de relatório ficam no cache, exigem confirmação antes do compartilhamento e são removidos após a folha nativa encerrar.

A revisão de 2026-11-27 após adicionar `expo-print` 58.0.9 também manteve os mesmos 20 avisos moderados, sem achados altos ou críticos e sem cadeia atribuível ao novo módulo. O HTML do comprovante escapa dados persistidos, o PDF fica no cache privado e é removido após o compartilhamento ou ao sair da pré-visualização. A folha nativa só abre por ação explícita.

A revisão de 2026-11-29 após adicionar `react-native-qrcode-svg` 6.3.56 manteve os mesmos 20 avisos moderados de tooling no `npm audit --omit=dev`, sem achados altos ou críticos e sem cadeia atribuível ao gerador. A biblioteca reutiliza `react-native-svg` 15.16.0 e gera o QR Code inteiramente no dispositivo. A chave Pix não é segredo de autenticação, mas pode identificar o recebedor; permanece no SQLite local por workspace e não é registrada em logs.

A simplificação local do Prompt 17 removeu cliente remoto, CLI de nuvem, polyfill de URL, SecureStore e Local Authentication porque não restaram consumidores locais independentes. O aplicativo não armazena e-mail, senha, token ou sessão. O SQLite continua protegido pelo sandbox do sistema operacional, mas não possui criptografia própria; esse risco permanece para a etapa de hardening local.

Em 7 de dezembro de 2026, a auditoria detectou um alerta crítico transitivo em `cross-spawn` 7.0.6, usado pelo tooling Expo/ESLint/Jest. Foi aplicado um override mínimo para 7.1.2, versão corrigida e compatível com os consumidores da linha 7; a nova execução removeu achados altos/críticos e voltou a reportar 20 avisos moderados nas cadeias `glob`/`minimatch` já aceitas acima. `npm audit fix --force` continua proibido porque sugere downgrades incompatíveis de Expo/Jest.

Referências: [advisory do Minimatch](https://github.com/isaacs/minimatch/security/advisories/GHSA-g3hv-75wg-m249) e [advisory do Glob](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4).

## Pendência de tooling

O `eslint-config-expo` 58 ainda depende de plugins cujos peers aceitam ESLint até a linha 9. Por isso o projeto mantém ESLint 9.39.5, apesar do aviso de fim de suporte emitido pelo npm, até que a configuração oficial seja compatível com ESLint 10. Não usar `--force` para combinar versões incompatíveis.
