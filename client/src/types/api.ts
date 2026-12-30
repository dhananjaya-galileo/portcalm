export type fetchDataProps = {
  endpoint: string;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  params?: any;
  data?: any;
  headers?: Record<string, string>;
  mode?: RequestMode;
  cache?: RequestCache;
  responseType?: "json" | "blob";
};

export type submitFormDataProps = {
  endpoint: string;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  cache?: RequestCache;
  headers?: Record<string, string>;
  mode?: RequestMode;
  formData: FormData;
  responseType?: "json" | "blob";
};
