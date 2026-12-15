import { Component, lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
const AdminPortal = lazy(() =>
  import("./pages/AdminPortal").then((module) => ({ default: module.AdminPortal }))
);
const CustomerPortal = lazy(() =>
  import("./pages/CustomerPortal").then((module) => ({ default: module.CustomerPortal }))
);
const DriverPortal = lazy(() =>
  import("./pages/DriverPortal").then((module) => ({ default: module.DriverPortal }))
);
const LoginPage = lazy(() => import("./pages/Login").then((module) => ({ default: module.LoginPage })));
const OwnerPortal = lazy(() =>
  import("./pages/OwnerPortal").then((module) => ({ default: module.OwnerPortal }))
);
const ProfilePage = lazy(() =>
  import("./pages/ProfilePage").then((module) => ({ default: module.ProfilePage }))
);
const SharedRidePage = lazy(() =>
  import("./pages/SharedRidePage").then((module) => ({ default: module.SharedRidePage }))
);
import { useLive } from "./services/live";
import { signInPath } from "./services/api";
import { canAccessPath, landingPathForUser } from "./services/rbac";

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-surface flex items-center justify-center p-6">
          <section className="max-w-lg w-full bg-surface-container-lowest rounded-2xl p-8 shadow-xl space-y-4">
            <div className="flex items-center gap-3 text-error">
              <span className="material-symbols-outlined text-[28px]">error</span>
              <h1 className="font-headline-sm text-headline-sm text-on-surface font-bold">
                Đã xảy ra lỗi giao diện
              </h1>
            </div>
            <p className="font-body-md text-body-md text-on-surface-variant">{this.state.error.message}</p>
            <button type="button" className="primary-button" onClick={() => this.setState({ error: null })}>
              Thử lại ngay
            </button>
          </section>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const { auth } = useLive();
  const user = auth?.user;
  const landing = landingPathForUser(user);

  function guarded(path: string, element: ReactNode) {
    if (!user) return <Navigate to={signInPath()} replace />;
    if (!canAccessPath(user, path)) return <Navigate to={landing} replace />;
    return element;
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-surface text-on-surface">
        <Suspense fallback={<p role="status">Đang tải màn hình…</p>}>
          <Routes>
            <Route path="/" element={<Navigate to={landing} replace />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/share/:token" element={<SharedRidePage />} />
            <Route
              path="/customer"
              element={
                user && !canAccessPath(user, "/customer") ? (
                  <Navigate to={landing} replace />
                ) : (
                  <CustomerPortal />
                )
              }
            />
            <Route path="/owner" element={guarded("/owner", <OwnerPortal />)} />
            <Route path="/driver" element={guarded("/driver", <DriverPortal />)} />
            <Route path="/admin" element={guarded("/admin", <AdminPortal />)} />
            <Route
              path="/profile"
              element={user ? <ProfilePage /> : <Navigate to={signInPath()} replace />}
            />
            <Route path="*" element={<Navigate to={landing} replace />} />
          </Routes>
        </Suspense>
      </div>
    </ErrorBoundary>
  );
}
