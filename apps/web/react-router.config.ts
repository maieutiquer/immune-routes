import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";

import type { Config } from "@react-router/dev/config";

const brotli = promisify(brotliCompress);
const zip = promisify(gzip);

export default {
  ssr: true,
  // Hashed assets never change. Compress them once at the highest level so
  // server.mjs can send the copies without spending request time on them.
  async buildEnd({ reactRouterConfig }) {
    const folder = join(reactRouterConfig.buildDirectory, "client/assets");
    const names = await readdir(folder);
    await Promise.all(
      names
        .filter((name) => /\.(js|css)$/.test(name))
        .map(async (name) => {
          const file = join(folder, name);
          const data = await readFile(file);
          // Match the size below which the compression middleware sends bytes as is.
          if (data.length < 1024) return;
          const params = { [constants.BROTLI_PARAM_SIZE_HINT]: data.length };
          await writeFile(file + ".br", await brotli(data, { params }));
          await writeFile(file + ".gz", await zip(data, { level: 9 }));
        }),
    );
  },
} satisfies Config;
