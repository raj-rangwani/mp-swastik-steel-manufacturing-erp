export type DataSource = "sample" | "database";

export interface ApiMeta {
  generatedAt: string;
  dataSource: DataSource;
  /** Human-readable notice, present while the data is not real. */
  notice?: string;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiFailure {
  success: false;
  error: { code: string; message: string };
  meta: ApiMeta;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;
