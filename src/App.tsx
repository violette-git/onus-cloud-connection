import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { RequireAuth } from "./components/RequireAuth";
import { PageLoading } from "./components/States";
import { useDocumentTitle } from "./hooks/useDocumentTitle";
import Landing from "./pages/Landing";

const RequestsBoard = lazy(() => import("./pages/RequestsBoard"));
const RequestNew = lazy(() => import("./pages/RequestNew"));
const RequestDetail = lazy(() => import("./pages/RequestDetail"));
const CollabsBoard = lazy(() => import("./pages/CollabsBoard"));
const CollabNew = lazy(() => import("./pages/CollabNew"));
const CollabDetail = lazy(() => import("./pages/CollabDetail"));
const ProfilePage = lazy(() => import("./pages/Profile"));
const InboxPage = lazy(() => import("./pages/Inbox"));
const ThreadPage = lazy(() => import("./pages/Thread"));
const SettingsPage = lazy(() => import("./pages/Settings"));
const AuthPage = lazy(() => import("./pages/Auth"));
const ResetPage = lazy(() => import("./pages/Reset"));
const TermsPage = lazy(() => import("./pages/Terms"));
const PrivacyPage = lazy(() => import("./pages/Privacy"));
const NotFound = lazy(() => import("./pages/NotFound"));

function Fallback() {
  return <PageLoading />;
}

export function App() {
  useDocumentTitle();
  return (
    <Suspense fallback={<Fallback />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Landing />} />
          <Route path="requests" element={<RequestsBoard />} />
          <Route
            path="requests/new"
            element={
              <RequireAuth>
                <RequestNew />
              </RequireAuth>
            }
          />
          <Route path="requests/:id" element={<RequestDetail />} />
          <Route path="collabs" element={<CollabsBoard />} />
          <Route
            path="collabs/new"
            element={
              <RequireAuth>
                <CollabNew />
              </RequireAuth>
            }
          />
          <Route path="collabs/:id" element={<CollabDetail />} />
          <Route path="u/:handle" element={<ProfilePage />} />
          <Route
            path="inbox"
            element={
              <RequireAuth>
                <InboxPage />
              </RequireAuth>
            }
          />
          <Route
            path="inbox/:handle"
            element={
              <RequireAuth>
                <ThreadPage />
              </RequireAuth>
            }
          />
          <Route
            path="settings"
            element={
              <RequireAuth>
                <SettingsPage />
              </RequireAuth>
            }
          />
          <Route path="auth" element={<AuthPage />} />
          <Route path="reset" element={<ResetPage />} />
          <Route path="terms" element={<TermsPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
