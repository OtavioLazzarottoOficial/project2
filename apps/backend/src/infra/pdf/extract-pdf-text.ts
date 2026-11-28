import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export class UnreadablePdfError extends Error {
  constructor() {
    super(
      'Não foi possível ler o PDF. Verifique se o arquivo não está corrompido.',
    );
    this.name = 'UnreadablePdfError';
  }
}

/**
 * Extrai o texto de cada página na ordem do PDF. Itens na mesma linha são
 * separados por espaço e quebras de linha do PDF viram `\n`.
 */
export async function extractPdfText(data: Uint8Array): Promise<string[]> {
  let document: Awaited<ReturnType<typeof getDocument>['promise']>;

  try {
    document = await getDocument({
      // O pdfjs transfere o buffer para o worker; copia para não invalidar o original.
      data: new Uint8Array(data),
      verbosity: 0,
      isEvalSupported: false,
      useSystemFonts: false,
    }).promise;
  } catch {
    throw new UnreadablePdfError();
  }

  try {
    const pages: string[] = [];

    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      let text = '';

      for (const item of content.items) {
        if ('str' in item) {
          text += item.str + (item.hasEOL ? '\n' : ' ');
        }
      }

      pages.push(text);
      page.cleanup();
    }

    return pages;
  } finally {
    await document.destroy();
  }
}
