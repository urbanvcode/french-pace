import TutorPage from "@/components/tutor/TutorPage";

/**
 * T.3b: the real new tutor page, on real routes. Under /design, so a production build answers 404 and
 * learners keep today's /tutor until T.3d switches it.
 */
export default function TutorLivePage() {
  return <TutorPage />;
}
