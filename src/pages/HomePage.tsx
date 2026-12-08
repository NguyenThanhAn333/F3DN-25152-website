import React, { useEffect } from 'react';
import { HeroSection } from '../sections/HeroSection';
import { AboutSection } from '../sections/AboutSection';
import { AchievementsSection } from '../sections/AchievementsSection';
import { ContactSection } from '../sections/ContactSection';
import { FaqPage } from './FaqPage';
import { useAppStore } from '../store/appStore';
import type { HomeSectionId } from '../types';

const SECTION_IDS: HomeSectionId[] = ['home', 'about', 'achievements', 'faq', 'contact'];

export const HomePage: React.FC = () => {
  const { setActiveSection } = useAppStore();

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveSection(visible[0].target.id as HomeSectionId);
        }
      },
      { rootMargin: '-28% 0px -45% 0px', threshold: [0.1, 0.35, 0.6] }
    );

    SECTION_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [setActiveSection]);

  return (
    <>
      <HeroSection />
      <AboutSection />
      <AchievementsSection />
      <FaqPage />
      <ContactSection />
    </>
  );
};
