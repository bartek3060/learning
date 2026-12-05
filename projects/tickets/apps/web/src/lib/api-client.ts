import axios from "axios";
import { getClientId } from "./client-id";

export const api = axios.create({
  baseURL: "/api",
  timeout: 10_000,
});

api.interceptors.request.use((config) => {
  config.headers.set("X-Client-Id", getClientId());
  return config;
});
