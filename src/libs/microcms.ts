// SDK利用準備
import { getSecret } from "astro:env/server";
import type { MicroCMSQueries, MicroCMSListContent } from "microcms-js-sdk";
import { createClient } from "microcms-js-sdk";

// 静的生成時に接続情報を確認し、ログには不足した変数名だけを出す。
function requireMicroCMSSecret(name: string): string {
  const value = getSecret(name)?.trim();
  if (!value) {
    throw new Error(`[microCMS] ビルド環境で ${name} が未設定または空です。`);
  }
  return value;
}

const client = createClient({
  serviceDomain: requireMicroCMSSecret("MICROCMS_SERVICE_DOMAIN"),
  apiKey: requireMicroCMSSecret("MICROCMS_API_KEY"),
});

// 型定義
export type Blog = {
  slug?: string;
  title: string;
  content: string;
  isPreview?: boolean;
} & MicroCMSListContent;

// slug が未設定の既存記事は、これまでの ID 付き URL で表示する。
export function getBlogSlug({ slug, id }: Pick<Blog, "slug" | "id">): string {
  return slug?.trim() || id;
}

function shouldIncludePreviewPosts(): boolean {
  // Workers Builds と Pages では、ビルド対象のブランチを示す変数名が異なる。
  const isWorkersBuild = getSecret("WORKERS_CI") === "1";
  const isPagesBuild = getSecret("CF_PAGES") === "1";
  if (isWorkersBuild || isPagesBuild) {
    const branch = getSecret(isWorkersBuild ? "WORKERS_CI_BRANCH" : "CF_PAGES_BRANCH");
    const productionBranch = getSecret("CF_PAGES_PRODUCTION_BRANCH") || "main";

    // ブランチ名が取得できない場合は、誤公開を防ぐため本番と同じ扱いにする。
    if (!branch) {
      return false;
    }

    // 本番以外のブランチでプレビュー記事を表示する。
    return branch !== productionBranch;
  }

  // ローカル開発時は Astro のサーバー側で .env の表示設定を読み込む。
  if (import.meta.env.DEV) {
    return getSecret("MICROCMS_INCLUDE_PREVIEW") === "true";
  }

  // ローカルの npm run build は本番と同じ表示にする。
  return false;
}

const includePreview = shouldIncludePreviewPosts();

// isPreview が false の記事と、項目の追加前に公開された未設定の記事を取得する。
const publicFilter = "isPreview[equals]false[or]isPreview[not_exists]";

function blogQueries(queries: MicroCMSQueries = {}): MicroCMSQueries {
  // プレビュー時は呼び出し元の検索条件をそのまま使う。
  if (includePreview) {
    return queries;
  }

  let filters = publicFilter;
  if (queries.filters) {
    // 既存の検索条件に [or] が含まれていても、全体に公開条件がかかるよう括弧で囲む。
    filters = `(${queries.filters})[and](${publicFilter})`;
  }

  return { ...queries, filters };
}

// API呼び出し
export const getBlogs = async (queries?: MicroCMSQueries) => {
  return client.getList<Blog>({ endpoint: "blogs", queries: blogQueries(queries) });
};

export const getAllBlogs = async (fields: string[] = ["id", "slug", "title", "content"]) => {
  return client.getAllContents<Blog>({
    endpoint: "blogs",
    queries: blogQueries({ fields }),
  });
};

export const getBlogDetail = async (
  contentId: string,
  queries?: MicroCMSQueries
) => {
  if (includePreview) {
    return client.getListDetail<Blog>({ endpoint: "blogs", contentId, queries });
  }

  // 詳細取得 API では filters が使えないため、一覧 API で ID を絞り込む。
  const { contents } = await getBlogs({ ...queries, ids: [contentId], limit: 1 });
  if (contents.length === 0) {
    throw new Error("Blog not found");
  }

  return contents[0];
};
