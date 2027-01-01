import { Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell.jsx";
import DashboardPage from "./components/DashboardPage.jsx";
import DealCollectionPage from "./components/DealCollectionPage.jsx";
import DealsPage from "./components/DealsPage.jsx";
import NotFoundPage from "./components/NotFoundPage.jsx";
import PreferencesPage from "./components/PreferencesPage.jsx";
import SavedCollectionDetailPage from "./components/SavedCollectionDetailPage.jsx";
import SavedCollectionsPage from "./components/SavedCollectionsPage.jsx";

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/preferences" element={<PreferencesPage />} />
        <Route path="/deals" element={<DealsPage />} />
        <Route path="/deals/collection" element={<DealCollectionPage />} />
        <Route path="/collections" element={<SavedCollectionsPage />} />
        <Route path="/collections/:collectionId" element={<SavedCollectionDetailPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
