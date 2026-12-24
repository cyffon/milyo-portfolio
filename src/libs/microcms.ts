// SDK利用準備
import { getSecret } from "astro:env/server";
import type { MicroCMSQueries, MicroCMSListContent } from "microcms-js-sdk";
import { createClient } from "microcms-js-sdk";

const client = createClient({
  serviceDomain: import.meta.env.MICROCMS_SERVICE_DOMAIN,
  apiKey: import.meta.env.MICROCMS_API_KEY,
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
  if (import.meta.env.CF_PAGES === "1") {
    const branch = import.meta.env.CF_PAGES_BRANCH;
    const productionBranch = import.meta.env.CF_PAGES_PRODUCTION_BRANCH || "main";

    // ブランチ名が取得できない場合は、誤公開を防ぐため本番と同じ扱いにする。
    if (!branch) {
      return false;
    }

    // Cloudflare Pages では、本番以外のブランチでプレビュー記事を表示する。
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

const endpoint = import.meta.env.MICROCMS_BLOG_ENDPOINT?.trim() || "blogs";

async function withMissingEndpointFallback<T>(request: Promise<T>, fallback: T): Promise<T> {
  try {
    return await request;
  } catch (error) {
    if (!(error instanceof Error && "status" in error && error.status === 404)) {
      throw error;
    }
    console.warn(
      "[microCMS] 記事一覧が 404 のため記事なしで生成します。MICROCMS_SERVICE_DOMAIN と MICROCMS_BLOG_ENDPOINT を確認してください。"
    );
    return fallback;
  }
}

export const getBlogs = async (queries?: MicroCMSQueries) => {
  return withMissingEndpointFallback(
    client.getList<Blog>({ endpoint, queries: blogQueries(queries) }),
    { contents: [], totalCount: 0, offset: queries?.offset ?? 0, limit: queries?.limit ?? 10 }
  );
};

export const getAllBlogs = async () => {
  return withMissingEndpointFallback(
    client.getAllContents<Blog>({
      endpoint,
      queries: blogQueries({ fields: ["id", "slug", "title", "content"] }),
    }),
    []
  );
};

export const getBlogDetail = async (
  contentId: string,
  queries?: MicroCMSQueries
) => {
  if (includePreview) {
    return client.getListDetail<Blog>({ endpoint, contentId, queries });
  }

  // 詳細取得 API では filters が使えないため、一覧 API で ID を絞り込む。
  const { contents } = await getBlogs({ ...queries, ids: [contentId], limit: 1 });
  if (contents.length === 0) {
    throw new Error("Blog not found");
  }

  return contents[0];
};
