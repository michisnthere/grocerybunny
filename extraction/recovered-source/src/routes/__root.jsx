import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import { DefaultCatchBoundary } from "@/components/DefaultCatchBoundary";
import { NotFound } from "@/components/NotFound";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/AuthContext";
import { Base44Scripts } from "base44:document";
import Layout from "@/components/Layout";
import appCss from "@/index.css?url";

const FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Ccircle cx='20' cy='20' r='20' fill='%232F5D46'/%3E%3Cellipse cx='15.2' cy='11.6' rx='3' ry='7' fill='%23FBF7EE' transform='rotate(-9 15.2 11.6)'/%3E%3Cellipse cx='24.8' cy='11.6' rx='3' ry='7' fill='%23FBF7EE' transform='rotate(9 24.8 11.6)'/%3E%3Ccircle cx='20' cy='24' r='8.4' fill='%23FBF7EE'/%3E%3Ccircle cx='17.1' cy='22.6' r='1.15' fill='%232F5D46'/%3E%3Ccircle cx='22.9' cy='22.6' r='1.15' fill='%232F5D46'/%3E%3Cpath d='M18.5 26q1.5 1.5 3 0' stroke='%232F5D46' stroke-width='1.2' fill='none' stroke-linecap='round'/%3E%3Cpath d='M20.2 15.4q3.6-3.4 7.6-1.9-1.1 4.2-6.7 4.6z' fill='%23A8BFA0'/%3E%3C/svg%3E";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Grocery Bunny — weekly grocery deals, grown with care" },
      {
        name: "description",
        content:
          "Grocery Bunny gathers weekly grocery ads from the stores you choose, keeps the household list, and works out which market is cheapest.",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: FAVICON },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400..700;1,9..144,400..600&family=DM+Sans:wght@400;500;600;700&family=Caveat:wght@500;600&display=swap",
      },
    ],
  }),
  errorComponent: DefaultCatchBoundary,
  notFoundComponent: () => <NotFound />,
  shellComponent: RootDocument,
  component: RootComponent,
});

function RootComponent() {
  return (
    <AuthProvider>
      <Layout>
        <Outlet />
      </Layout>
      <Toaster />
    </AuthProvider>
  );
}

function RootDocument({ children }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body data-react-root="true">
        {children}
        <Base44Scripts />
        <Scripts />
      </body>
    </html>
  );
}