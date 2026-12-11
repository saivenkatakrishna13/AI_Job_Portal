import React, { Suspense, useContext, useEffect, useRef } from "react";
import "./App.css";
import { Context } from "./main";
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Toaster, toast } from "react-hot-toast";
import api, { onSessionExpired } from "./utils/api";
import Navbar from "./components/Layout/Navbar";
import Footer from "./components/Layout/Footer";
import GreetingBanner from "./components/Layout/GreetingBanner";
import ProtectedRoute from "./components/Layout/ProtectedRoute";

// Page-level code splitting (Part C Phase 7): each route's code loads on
// demand so the entry chunk stays small.
const Login = React.lazy(() => import("./components/Auth/Login"));
const Register = React.lazy(() => import("./components/Auth/Register"));
const Home = React.lazy(() => import("./components/Home/Home"));
const Jobs = React.lazy(() => import("./components/Job/Jobs"));
const JobDetails = React.lazy(() => import("./components/Job/JobDetails"));
const Application = React.lazy(() => import("./components/Application/Application"));
const MyApplications = React.lazy(() => import("./components/Application/MyApplications"));
const PostJob = React.lazy(() => import("./components/Job/PostJob"));
const NotFound = React.lazy(() => import("./components/NotFound/NotFound"));
const MyJobs = React.lazy(() => import("./components/Job/MyJobs"));
const SavedJobs = React.lazy(() => import("./components/Job/SavedJobs"));
const CandidateDashboard = React.lazy(
  () => import("./components/Candidate/CandidateDashboard")
);
const RecruiterDashboard = React.lazy(
  () => import("./components/Recruiter/RecruiterDashboard")
);
const Profile = React.lazy(() => import("./components/Profile/Profile"));

const PageSpinner = () => (
  <div
    className="min-h-[60vh] flex items-center justify-center"
    role="status"
    aria-label="Loading page"
  >
    <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
  </div>
);

// Restore scroll position on navigation (master prompt §8 F3). Rendering it
// inside BrowserRouter is what lets it read the current location.
const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pathname]);
  return null;
};

// One product name in the browser tab, per page.
const PAGE_TITLES = {
  "/": "CareerBridge — Find jobs and hire with AI",
  "/job/getall": "Jobs · CareerBridge",
  "/login": "Sign in · CareerBridge",
  "/register": "Create an account · CareerBridge",
  "/candidate/dashboard": "Candidate dashboard · CareerBridge",
  "/recruiter/dashboard": "Recruiter dashboard · CareerBridge",
  "/job/post": "Post a job · CareerBridge",
  "/job/me": "My jobs · CareerBridge",
  "/job/saved": "Saved jobs · CareerBridge",
  "/applications/me": "Applications · CareerBridge",
  "/profile": "Your profile · CareerBridge",
};

const RouteTitle = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    const known = PAGE_TITLES[pathname];
    document.title = known || (pathname.startsWith("/job/") ? "Job details · CareerBridge" : "CareerBridge");
  }, [pathname]);
  return null;
};

// Reacts to a 401 on any protected request: one message, one redirect, no
// matter how many requests failed at the same moment.
const SessionWatcher = () => {
  const { isAuthorized, setIsAuthorized, setUser } = useContext(Context);
  const navigateTo = useNavigate();

  // A 401 only means "expired" for someone who was signed in. A first-time
  // visitor's boot check returns 401 too, and must not see that message.
  const wasSignedIn = useRef(isAuthorized);
  useEffect(() => {
    wasSignedIn.current = isAuthorized;
  }, [isAuthorized]);

  useEffect(() => {
    const unsubscribe = onSessionExpired(() => {
      if (!wasSignedIn.current) return;
      setIsAuthorized(false);
      setUser({});
      toast.error("Your session has expired. Please sign in again.", { id: "session-expired" });
      navigateTo("/login", { replace: true });
    });
    return unsubscribe;
  }, [setIsAuthorized, setUser, navigateTo]);

  return null;
};

const App = () => {
  const { isAuthorized, setIsAuthorized, setUser, setAuthLoading } = useContext(Context);
  useEffect(() => {
    const fetchUser = async () => {
      try {
        const response = await api.get("/user/getuser");
        setUser(response.data.user);
        setIsAuthorized(true);
      } catch (error) {
        setIsAuthorized(false);
      } finally {
        setAuthLoading(false);
      }
    };
    fetchUser();
  }, []);

  return (
    <>
      <BrowserRouter>
        <ScrollToTop />
        <RouteTitle />
        <SessionWatcher />
        <Navbar />
        {/* One-time personalized greeting banner, shown after login only */}
        <GreetingBanner />
        <Suspense fallback={<PageSpinner />}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/" element={<Home />} />
            {/* Guests may browse jobs; applying still requires an account. */}
            <Route path="/job/getall" element={<Jobs />} />
            <Route path="/job/:id" element={<JobDetails />} />
            <Route path="/job/saved" element={<ProtectedRoute requiredRole="Job Seeker"><SavedJobs /></ProtectedRoute>} />
            <Route path="/candidate/dashboard" element={<ProtectedRoute requiredRole="Job Seeker"><CandidateDashboard /></ProtectedRoute>} />
            <Route path="/recruiter/dashboard" element={<ProtectedRoute requiredRole="Employer"><RecruiterDashboard /></ProtectedRoute>} />
            <Route path="/application/:id" element={<ProtectedRoute requiredRole="Job Seeker"><Application /></ProtectedRoute>} />
            <Route path="/applications/me" element={<ProtectedRoute><MyApplications /></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
            <Route path="/job/post" element={<ProtectedRoute requiredRole="Employer"><PostJob /></ProtectedRoute>} />
            <Route path="/job/me" element={<ProtectedRoute requiredRole="Employer"><MyJobs /></ProtectedRoute>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
        <Footer />
        {/* Bottom-right on purpose: a top-centred toast covered the sticky
            navigation on phones. */}
        <Toaster
          position="bottom-right"
          containerStyle={{ bottom: 24, right: 24 }}
          toastOptions={{ duration: 4000, style: { maxWidth: "26rem" } }}
        />
      </BrowserRouter>
    </>
  );
};

export default App;
