import React, { Suspense, useContext, useEffect, useRef } from "react";
import "./App.css";
import { Context } from "./main";
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Toaster, toast } from "react-hot-toast";
import { motion, useReducedMotion } from "framer-motion";
import api, { onSessionExpired } from "./utils/api";
import ServerWait from "./components/Layout/ServerWait";
import Navbar from "./components/Layout/Navbar";
import Footer from "./components/Layout/Footer";
import GreetingBanner from "./components/Layout/GreetingBanner";
import ProtectedRoute from "./components/Layout/ProtectedRoute";
import CommandPalette from "./components/site/CommandPalette";
import MobileNav from "./components/site/MobileNav";
import BackToTop from "./components/site/BackToTop";

// Page-level code splitting: each route's code loads on demand so the entry
// chunk stays small.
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
const CandidateDashboard = React.lazy(() => import("./components/Candidate/CandidateDashboard"));
const RecruiterDashboard = React.lazy(() => import("./components/Recruiter/RecruiterDashboard"));
const Profile = React.lazy(() => import("./components/Profile/Profile"));

const PageSpinner = () => (
  <div className="flex min-h-[60vh] items-center justify-center" role="status" aria-label="Loading page">
    <div className="h-10 w-10 animate-spin rounded-full border-4 border-[var(--cb-brand-500)] border-t-transparent" />
  </div>
);

// Fade-and-slide page transition (~250ms). Respects reduced motion.
const PageTransition = ({ children }) => {
  const { pathname } = useLocation();
  const reduced = useReducedMotion();
  return (
    <motion.main
      key={pathname}
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduced ? 0 : 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="min-h-[60vh] pb-20 md:pb-0"
    >
      {children}
    </motion.main>
  );
};

// Restore scroll position on navigation.
const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pathname]);
  return null;
};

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

// Reacts to a 401 on any protected request: one message, one redirect.
const SessionWatcher = () => {
  const { isAuthorized, setIsAuthorized, setUser } = useContext(Context);
  const navigateTo = useNavigate();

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
  const { setIsAuthorized, setUser, setAuthLoading } = useContext(Context);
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
    <BrowserRouter>
      <ScrollToTop />
      <RouteTitle />
      <SessionWatcher />
      <ServerWait />
      <Navbar />
      <GreetingBanner />
      <Suspense fallback={<PageSpinner />}>
        <PageTransition>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/" element={<Home />} />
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
        </PageTransition>
      </Suspense>
      <Footer />
      <MobileNav />
      <BackToTop />
      <CommandPalette />
      <Toaster
        position="bottom-right"
        containerStyle={{ bottom: 88, right: 24 }}
        toastOptions={{
          duration: 4000,
          style: {
            maxWidth: "26rem",
            background: "var(--cb-surface-elevated)",
            color: "var(--cb-text)",
            border: "1px solid var(--cb-border)",
            borderRadius: "12px",
            boxShadow: "var(--cb-shadow-lg)",
          },
        }}
      />
    </BrowserRouter>
  );
};

export default App;
