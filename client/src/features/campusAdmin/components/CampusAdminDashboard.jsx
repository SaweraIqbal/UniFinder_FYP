import { useState } from "react";
import { Sidebar, Header } from "./Layout";
import { useCampusAdmin } from "./CampusAdminContext";

import OverviewPage,          { OverviewActions }          from "./pages/OverviewPage";
import CampusProfilePage                                   from "./pages/CampusProfilePage";
import ProgramOfferingsPage from "./pages/ProgramOfferingsPage";
import ProgramRequestsPage                                 from "./pages/ProgramRequestsPage";
import ApplicantsPage                                      from "./pages/ApplicantsPage";
import FacilitiesPage                                      from "./pages/FacilitiesPage";
import GalleryPage,           { GalleryActions }           from "./pages/GalleryPage";
import SocietiesPage,         { SocietiesActions }         from "./pages/SocietiesPage";
import CampusHostelsPage                                   from "./pages/CampusHostelsPage";
import HostelReviewPage                                    from "./pages/CampusHostelReviewPage";
import ActivityLogPage                                     from "./pages/ActivityLogPage";

function PageActions({ page, uploadOpen, setUploadOpen, addSociety, setAddSociety }) {
  switch (page) {
    case "overview":
      return <OverviewActions />;
    case "gallery":
      return <GalleryActions onUpload={() => setUploadOpen(true)} />;
    case "societies":
      return <SocietiesActions onAdd={() => setAddSociety(true)} />;
    default:
      return null;
  }
}

function ActivePage({ page, galleryUploadTrigger, societyAddTrigger }) {
  switch (page) {
    case "overview":          return <OverviewPage />;
    case "campus-profile":    return <CampusProfilePage />;
    case "program-offerings": return <ProgramOfferingsPage />;
    case "program-requests":  return <ProgramRequestsPage />;
    case "applicants":        return <ApplicantsPage />;
    case "facilities":        return <FacilitiesPage />;
    case "gallery":           return <GalleryPage externalUploadTrigger={galleryUploadTrigger} />;
    case "societies":         return <SocietiesPage externalAddTrigger={societyAddTrigger} />;
    case "hostels":           return <CampusHostelsPage />;
    case "hostel-review":     return <HostelReviewPage />;
    case "activity":          return <ActivityLogPage />;
    default:                  return <OverviewPage />;
  }
}

export default function CampusAdminDashboard() {
  const { currentPage } = useCampusAdmin();

  const [galleryUpload, setGalleryUpload] = useState(0);
  const [societyAdd,    setSocietyAdd]    = useState(0);

  const rightContent = (
    <PageActions
      page={currentPage}
      uploadOpen={galleryUpload}
      setUploadOpen={() => setGalleryUpload((n) => n + 1)}
      addSociety={societyAdd}
      setAddSociety={() => setSocietyAdd((n) => n + 1)}
    />
  );

  return (
    <div className="h-screen flex bg-gray-50 overflow-hidden">

      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        <Header rightContent={rightContent} />

        <main className="flex-1 min-h-0 overflow-y-auto">
          <div className="max-w-[1200px] mx-auto px-8 py-8">
            <ActivePage
              page={currentPage}
              galleryUploadTrigger={galleryUpload}
              societyAddTrigger={societyAdd}
            />
          </div>
        </main>

      </div>
    </div>
  );
}
