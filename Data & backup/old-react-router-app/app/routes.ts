import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  layout("routes/layout.tsx", [
    index("routes/home.tsx"),
    route("login", "routes/login.tsx"),
    route("privacy", "routes/privacy.tsx"),
    route("exam/:id", "routes/exam.tsx"),
    route("admin", "routes/admin/questions.tsx"),
    route("admin/upload", "routes/admin/upload.tsx"),
    route("admin/questions/:id", "routes/admin/edit.tsx"),
  ]),
  route("auth/callback", "routes/callback.ts"),
  route("logout", "routes/logout.ts"),
] satisfies RouteConfig;
