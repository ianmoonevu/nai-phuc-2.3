import { useAdminAuth } from './useAdminAuth';
import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  ProjectCaseStudy,
  JournalArticle,
  MediaItem,
  ConsultationRequest,
  SiteBranding,
  StrategicPartner,
  EpcSectionConfig,
  AboutPageInfo,
  LeadershipHead,
  AdvisoryMember
} from '../types';
import {
  PROJECT_CASES,
  JOURNAL_ARTICLES,
  INITIAL_STRATEGIC_PARTNERS,
  INITIAL_EPC_CONFIG,
  INITIAL_ABOUT_INFO,
  LEADERSHIP_HEADS,
  ADVISORY_BOARD
} from '../data/mockData';
import { slugify } from '../utils/router';
import { compressAndOptimizeImage } from '../utils/imageOptimizer';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  fetchBrandingFromSupabase,
  saveBrandingToSupabase,
  subscribeToBrandingRealtime,
  fetchProjectsFromSupabase,
  saveProjectToSupabase,
  deleteProjectFromSupabase,
  subscribeToProjectsRealtime,
  fetchArticlesFromSupabase,
  saveArticleToSupabase,
  deleteArticleFromSupabase,
  subscribeToArticlesRealtime,
  fetchConsultationsFromSupabase,
  saveConsultationToSupabase,
  deleteConsultationFromSupabase,
  subscribeToConsultationsRealtime,
  fetchMediaItemsFromSupabase,
  saveMediaItemToSupabase,
  deleteMediaItemFromSupabase,
  subscribeToMediaRealtime,
  fetchEpcPartnersFromSupabase,
  saveEpcPartnersToSupabase,
  subscribeToEpcPartnersRealtime,
  fetchAboutInfoFromSupabase,
  saveAboutInfoToSupabase,
  fetchEpcConfigFromSupabase,
  saveEpcConfigToSupabase,
  uploadFileToSupabaseStorage
} from '../lib/supabaseSync';

const INITIAL_CONSULTATIONS: ConsultationRequest[] = [
  {
    id: 'req-2026-0908-01',
    name: 'Nguyen Van Ha',
    firm: 'Coteccons Engineering Corp',
    email: 'ha.nguyen@coteccons.vn',
    phone: '+84 908 123 456',
    projectType: 'Industrial Flooring',
    slabArea: '45,000 m²',
    targetDate: 'Oct 2026',
    submittedAt: '2026-09-08T14:20:00Z',
    status: 'new',
    notes: 'High-bay automated warehouse in Binh Duong requiring Fmin 75 tolerance and 110 kN point loads.'
  },
  {
    id: 'req-2026-0908-02',
    name: 'David Thorne',
    firm: 'Arup Structural & Geotech',
    email: 'd.thorne@arup.com',
    phone: '+65 6745 8890',
    projectType: 'Precast Tunnel Liners',
    slabArea: '12,500 segments',
    targetDate: 'Nov 2026',
    submittedAt: '2026-09-08T09:45:00Z',
    status: 'new',
    notes: 'Inquiry for HF-10020 high tensile fiber (2000 MPa) substitution for welded wire cages in metro tunnel rings.'
  },
  {
    id: 'req-2026-0907-01',
    name: 'Le Quang Minh',
    firm: 'Tan Phat Long EPC',
    email: 'minh.lq@tanphatlong.com.vn',
    phone: '+84 912 345 678',
    projectType: 'Industrial Flooring',
    slabArea: '28,000 m²',
    targetDate: 'Q4 2026',
    submittedAt: '2026-09-07T16:10:00Z',
    status: 'reviewed',
    notes: 'Cold storage facility at VSIP II. Sub-zero thermal cycling with jointless floor specifications.'
  },
  {
    id: 'req-2026-0907-02',
    name: 'Sarah Chen',
    firm: 'Sembcorp Infrastructure',
    email: 'sarah.chen@sembcorp.com',
    phone: '+65 9182 3411',
    projectType: 'Ports & Hardstands',
    slabArea: '60,000 m²',
    targetDate: 'Dec 2026',
    submittedAt: '2026-09-07T11:30:00Z',
    status: 'in-progress',
    notes: 'Heavy container terminal hardstand with 85-tonne reach stackers. Needs TR34 dual wheel verification.'
  },
  {
    id: 'req-2026-0906-01',
    name: 'Tran Hoang Nam',
    firm: 'Ban Thach Geotechnical Co.',
    email: 'nam.th@banthach.vn',
    phone: '+84 938 765 432',
    projectType: 'Industrial Flooring',
    slabArea: '35,000 m²',
    targetDate: 'Oct 2026',
    submittedAt: '2026-09-06T15:05:00Z',
    status: 'reviewed',
    notes: 'Requesting dosage calculation for 180mm slab with C30/37 concrete under 75 kN forklift loads.'
  },
  {
    id: 'req-2026-0905-01',
    name: 'Kenji Takahashi',
    firm: 'Toda Vietnam Corp',
    email: 'takahashi.k@toda.com.vn',
    phone: '+84 903 889 900',
    projectType: 'Automotive Plant',
    slabArea: '52,000 m²',
    targetDate: 'Jan 2027',
    submittedAt: '2026-09-05T13:40:00Z',
    status: 'completed',
    notes: 'Automotive stamping plant with vibrating machine foundations and heavy roll container routes.'
  },
  {
    id: 'req-2026-0905-02',
    name: 'Pham Thi Huong',
    firm: 'Newtecons Construction',
    email: 'huong.pt@newtecons.vn',
    phone: '+84 977 445 566',
    projectType: 'Logistics & Warehousing',
    slabArea: '22,000 m²',
    targetDate: 'Nov 2026',
    submittedAt: '2026-09-05T08:15:00Z',
    status: 'completed',
    notes: 'Laser screed pour scheduling acceleration inquiry. Aiming to cut 10 calendar days.'
  },
  {
    id: 'req-2026-0904-01',
    name: 'Marcus Weber',
    firm: 'Hochtief Logistics & Industrial',
    email: 'm.weber@hochtief-logistics.de',
    phone: '+49 69 9876 543',
    projectType: 'Industrial Flooring',
    slabArea: '40,000 m²',
    targetDate: 'Nov 2026',
    submittedAt: '2026-09-04T17:20:00Z',
    status: 'completed',
    notes: 'EPD verification and embodied carbon calculation for DGNB Platinum warehouse certification.'
  },
  {
    id: 'req-2026-0903-01',
    name: 'Vu Dinh Long',
    firm: 'Hop Luc Construction JSC',
    email: 'long.vd@hopluc.vn',
    phone: '+84 909 234 567',
    projectType: 'Commercial Slabs',
    slabArea: '18,500 m²',
    targetDate: 'Oct 2026',
    submittedAt: '2026-09-03T10:00:00Z',
    status: 'completed',
    notes: 'Multi-level parking deck with HF-6535 fiber for shrinkage and chloride penetration resistance.'
  },
  {
    id: 'req-2026-0902-01',
    name: 'Elena Rossi',
    firm: 'Mapei Structural Systems',
    email: 'e.rossi@mapei.it',
    phone: '+39 02 3767 112',
    projectType: 'Precast Elements',
    slabArea: '15,000 m²',
    targetDate: 'Q1 2027',
    submittedAt: '2026-09-02T14:30:00Z',
    status: 'completed',
    notes: 'Precast box culvert joint trial with collated fibers and superplasticizer compatibility testing.'
  }
];

const INITIAL_MEDIA_ITEMS: MediaItem[] = [
  {
    id: 'media-app-industrial',
    name: 'Industrial Flooring App Cover',
    url: '/images/applications/app-industrial-flooring.svg',
    size: '18 KB',
    dimensions: '1200 x 800',
    uploadedAt: 'Oct 28, 2024',
    category: 'knowledge'
  },
  {
    id: 'media-app-logistics',
    name: 'Logistics Jointless Bay',
    url: '/images/applications/app-logistics.svg',
    size: '22 KB',
    dimensions: '1200 x 800',
    uploadedAt: 'Oct 15, 2024',
    category: 'knowledge'
  },
  {
    id: 'media-app-port',
    name: 'Port Terminal Heavy Pavement',
    url: '/images/applications/app-port-terminal.svg',
    size: '19 KB',
    dimensions: '1200 x 800',
    uploadedAt: 'Sep 30, 2024',
    category: 'knowledge'
  },
  {
    id: 'media-app-tunnel',
    name: 'Precast Tunnel Segments',
    url: '/images/applications/app-tunnel-precast.svg',
    size: '21 KB',
    dimensions: '1200 x 800',
    uploadedAt: 'Sep 14, 2024',
    category: 'knowledge'
  },
  {
    id: 'media-prj-geely',
    name: 'Geely Automotive Plant Cover',
    url: '/images/projects/project-geely.svg',
    size: '24 KB',
    dimensions: '1200 x 800',
    uploadedAt: 'Oct 20, 2024',
    category: 'projects'
  },
  {
    id: 'media-prj-sailun',
    name: 'Sailun Tire Vietnam Complex',
    url: '/images/projects/project-sailun.svg',
    size: '26 KB',
    dimensions: '1200 x 800',
    uploadedAt: 'Sep 10, 2024',
    category: 'projects'
  },
  {
    id: 'media-prj-jinyu',
    name: 'Jinyu Vietnam Tires Slab',
    url: '/images/projects/project-jinyu.svg',
    size: '25 KB',
    dimensions: '1200 x 800',
    uploadedAt: 'Aug 18, 2024',
    category: 'projects'
  },
  {
    id: 'media-gallery-pour',
    name: 'Laser Screed Concrete Pour',
    url: '/images/projects/gallery/gallery-screed-pour.svg',
    size: '28 KB',
    dimensions: '1200 x 800',
    uploadedAt: 'Jul 22, 2024',
    category: 'projects'
  },
  {
    id: 'media-gallery-astm',
    name: 'ASTM C1609 Beam Test',
    url: '/images/projects/gallery/gallery-astm-test.svg',
    size: '31 KB',
    dimensions: '1200 x 800',
    uploadedAt: 'Jul 15, 2024',
    category: 'projects'
  },
  {
    id: 'media-gallery-joint',
    name: 'Armored Expansion Joint Detail',
    url: '/images/projects/gallery/gallery-armored-joint.svg',
    size: '20 KB',
    dimensions: '1200 x 800',
    uploadedAt: 'Jun 30, 2024',
    category: 'projects'
  }
];

interface DataContextType {
  projects: ProjectCaseStudy[];
  articles: JournalArticle[];
  mediaItems: MediaItem[];
  consultationRequests: ConsultationRequest[];
  branding: SiteBranding;
  updateBranding: (updated: Partial<SiteBranding>) => Promise<boolean>;
  resetBranding: () => Promise<boolean>;
  updateProject: (id: string, updated: Partial<ProjectCaseStudy>) => Promise<boolean>;
  addProject: (newProject: ProjectCaseStudy) => Promise<boolean>;
  deleteProject: (id: string) => Promise<boolean>;
  updateArticle: (id: string, updated: Partial<JournalArticle>) => Promise<boolean>;
  addArticle: (newArticle: JournalArticle) => Promise<boolean>;
  deleteArticle: (id: string) => Promise<boolean>;
  uploadImageFile: (file: File, category?: MediaItem['category']) => Promise<MediaItem>;
  addMediaItem: (item: MediaItem) => Promise<boolean>;
  updateMediaItem: (id: string, updated: Partial<MediaItem>) => Promise<boolean>;
  replaceMediaItem: (id: string, newUrl: string, newName?: string) => Promise<boolean>;
  deleteMediaItem: (id: string) => Promise<boolean>;
  addConsultationRequest: (request: Omit<ConsultationRequest, 'id' | 'submittedAt'>) => Promise<{ ok: boolean; record?: ConsultationRequest; error?: string }>;
  updateConsultationStatus: (id: string, status: ConsultationRequest['status']) => Promise<boolean>;
  deleteConsultationRequest: (id: string) => Promise<boolean>;
  resetToDefaults: () => void;
  toggleProjectHighlight: (id: string) => Promise<boolean>;
  exportBackupData: (type?: 'all' | 'projects' | 'knowledge') => any;
  importBackupData: (payload: any, mode?: 'merge' | 'replace') => { success: boolean; projectCount: number; articleCount: number; message: string };
  isAdminAuthenticated: boolean;
  loginAdmin: (id: string, pass: string) => Promise<boolean>;
  logoutAdmin: () => void;

  // EPC Partners (Main Page)
  epcPartners: StrategicPartner[];
  updateEpcPartner: (id: string, updated: Partial<StrategicPartner>) => Promise<boolean>;
  addEpcPartner: (partner: Omit<StrategicPartner, 'id'>) => Promise<StrategicPartner | null>;
  deleteEpcPartner: (id: string) => Promise<boolean>;
  reorderEpcPartners: (partners: StrategicPartner[]) => Promise<boolean>;
  resetEpcPartners: () => Promise<boolean>;
  epcSectionConfig: EpcSectionConfig;
  updateEpcSectionConfig: (updated: Partial<EpcSectionConfig>) => Promise<boolean>;

  // About Us Page (Information, Leadership, Advisory Board)
  aboutInfo: AboutPageInfo;
  updateAboutInfo: (updated: Partial<AboutPageInfo>) => void;
  resetAboutInfo: () => void;
  leadershipHeads: LeadershipHead[];
  updateLeadershipHead: (idOrName: string, updated: Partial<LeadershipHead>) => void;
  addLeadershipHead: (head: Omit<LeadershipHead, 'id'>) => LeadershipHead;
  deleteLeadershipHead: (idOrName: string) => void;
  resetLeadershipHeads: () => void;
  advisoryMembers: AdvisoryMember[];
  updateAdvisoryMember: (idOrName: string, updated: Partial<AdvisoryMember>) => void;
  addAdvisoryMember: (member: Omit<AdvisoryMember, 'id'>) => AdvisoryMember;
  deleteAdvisoryMember: (idOrName: string) => void;
  resetAdvisoryMembers: () => void;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

const PROJECTS_STORAGE_KEY = 'hoki_projects_v1';
const ARTICLES_STORAGE_KEY = 'hoki_articles_v1';
const MEDIA_STORAGE_KEY = 'hoki_media_v1';
const CONSULTATIONS_STORAGE_KEY = 'hoki_consultations_v1';
const BRANDING_STORAGE_KEY = 'hoki_branding_v1';
const EPC_PARTNERS_STORAGE_KEY = 'hoki_epc_partners_v1';
const EPC_CONFIG_STORAGE_KEY = 'hoki_epc_config_v1';
const ABOUT_INFO_STORAGE_KEY = 'hoki_about_info_v1';
const LEADERSHIP_STORAGE_KEY = 'hoki_leadership_v1';
const ADVISORY_STORAGE_KEY = 'hoki_advisory_v1';

const DEFAULT_BRANDING: SiteBranding = {
  headerLogoUrl: '',
  headerLogoHeight: 44,
  footerLogoUrl: '',
  footerLogoHeight: 56,
  faviconUrl: '/favicon.svg',

  // Hotline / Call Now Configuration
  hotlinePhone: '0916 576 156',
  hotlineLabel: 'CALL NOW',
  hotlineSubtitle: 'Direct Engineering Support',
  hotlineEnabled: true,
  contactEmail: 'engineering@hoki-fiber.com',

  // Social Media Channels
  socialLinks: {
    facebook: { url: 'https://www.facebook.com', enabled: true },
    zalo: { url: 'https://zalo.me/0916576156', enabled: true },
    linkedin: { url: 'https://www.linkedin.com', enabled: true },
    youtube: { url: 'https://www.youtube.com/@hokimetal', enabled: true },
    tiktok: { url: 'https://www.tiktok.com/@hokimetal', enabled: true }
  },

  // Main page hero picture (behind the box of text)
  heroImageUrl: '/images/hoki-industrial-floor-hero.svg',
  heroOverlayOpacity: 15,

  // Main page YouTube video
  mainPageYoutubeUrl: 'https://www.youtube.com/@hokimetal',
  mainPageVideoTitle: 'HOKI Steel Fiber Concrete Systems - Official Video @hokimetal',
  mainPageVideoChannelUrl: 'https://www.youtube.com/@hokimetal',
  mainPageVideoChannelName: '@hokimetal',
  mainPageVideoAutoplay: true,
  mainPageVideoMuted: true,
  mainPageVideoDefaultOpen: true,

  // About Us page pictures (all)
  aboutHeroImageUrl: '/images/hoki-greener-tomorrow-hero.svg',
  aboutFactoryImageUrl: '/images/factory-alpha-hub.svg',
  aboutLeadershipAvatars: {
    'Nguyen Van An': '/images/team/avatar-david.svg',
    'Pham Thi Mai': '/images/team/avatar-elena.svg',
    'Le Hoang Long': '/images/team/avatar-alan.svg'
  },
  aboutAdvisoryAvatars: {
    'Dr. Alan Turing': '/images/team/avatar-alan.svg',
    'Sarah Jenkins': '/images/team/avatar-elena.svg',
    'Prof. Kenji Sato': '/images/team/avatar-david.svg'
  }
};

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [projects, setProjects] = useState<ProjectCaseStudy[]>(() => {
    try {
      const stored = localStorage.getItem(PROJECTS_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((p: any) => ({
            ...p,
            slug: p.slug ? slugify(p.slug) : slugify(p.title || p.code || p.id)
          }));
        }
      }
    } catch {
      // fallback to mock
    }
    return PROJECT_CASES;
  });

  const [articles, setArticles] = useState<JournalArticle[]>(() => {
    try {
      const stored = localStorage.getItem(ARTICLES_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // fallback to mock
    }
    return JOURNAL_ARTICLES;
  });

  const [mediaItems, setMediaItems] = useState<MediaItem[]>(() => {
    try {
      const stored = localStorage.getItem(MEDIA_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // fallback
    }
    return INITIAL_MEDIA_ITEMS;
  });

  const [consultationRequests, setConsultationRequests] = useState<ConsultationRequest[]>([]);

  const [branding, setBranding] = useState<SiteBranding>(() => {
    try {
      const stored = localStorage.getItem(BRANDING_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        return {
          ...DEFAULT_BRANDING,
          ...parsed,
          hotlinePhone: parsed.hotlinePhone || DEFAULT_BRANDING.hotlinePhone,
          hotlineLabel: parsed.hotlineLabel || DEFAULT_BRANDING.hotlineLabel,
          hotlineSubtitle: parsed.hotlineSubtitle || DEFAULT_BRANDING.hotlineSubtitle,
          hotlineEnabled: parsed.hotlineEnabled !== undefined ? parsed.hotlineEnabled : DEFAULT_BRANDING.hotlineEnabled,
          socialLinks: {
            ...DEFAULT_BRANDING.socialLinks,
            ...(parsed.socialLinks || {})
          }
        };
      }
    } catch {
      // fallback
    }
    return DEFAULT_BRANDING;
  });

  // Sync favicon with DOM
  useEffect(() => {
    const iconUrl = branding.faviconUrl || '/favicon.svg';
    let link: HTMLLinkElement | null = document.querySelector("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = iconUrl;
  }, [branding.faviconUrl]);

  // Real-time Shared Cloud Persistence via Supabase Centralized Database
  useEffect(() => {
    if (isSupabaseConfigured) {
      console.log('🔗 Connecting to Supabase Cloud Database...');

      // 1. Initial Fetch from Supabase
      fetchBrandingFromSupabase().then((data) => {
        if (data) {
          setBranding((prev) => ({ ...prev, ...data }));
        }
      });

      fetchProjectsFromSupabase().then((data) => {
        if (data && data.length > 0) {
          setProjects(data);
        }
      });

      fetchArticlesFromSupabase().then((data) => {
        if (data && data.length > 0) {
          setArticles(data);
        }
      });



      fetchMediaItemsFromSupabase().then((data) => {
        if (data && data.length > 0) {
          setMediaItems(data);
        }
      });

      fetchEpcPartnersFromSupabase().then((data) => {
        if (data && data.length > 0) {
          setEpcPartners(data);
        }
      });

      fetchAboutInfoFromSupabase().then((data) => {
        if (data) {
          setAboutInfo((prev) => ({ ...prev, ...data }));
        }
      });

      fetchEpcConfigFromSupabase().then((data) => {
        if (data) {
          setEpcSectionConfig((prev) => ({ ...prev, ...data }));
        }
      });

      // 2. Real-time Subscriptions to Supabase Tables
      const unsubSupabaseBranding = subscribeToBrandingRealtime((freshBranding) => {
        setBranding((prev) => ({ ...prev, ...freshBranding }));
      });

      const unsubSupabaseProjects = subscribeToProjectsRealtime((freshProjects) => {
        if (freshProjects && freshProjects.length > 0) {
          setProjects(freshProjects);
        }
      });

      const unsubSupabaseArticles = subscribeToArticlesRealtime((freshArticles) => {
        if (freshArticles && freshArticles.length > 0) {
          setArticles(freshArticles);
        }
      });

      const unsubSupabaseConsultations = () => {};

      const unsubSupabaseMedia = subscribeToMediaRealtime((freshMedia) => {
        if (freshMedia && freshMedia.length > 0) {
          setMediaItems(freshMedia);
        }
      });

      const unsubSupabaseEpc = subscribeToEpcPartnersRealtime((freshPartners) => {
        if (freshPartners && freshPartners.length > 0) {
          setEpcPartners(freshPartners);
        }
      });

      return () => {
        unsubSupabaseBranding();
        unsubSupabaseProjects();
        unsubSupabaseArticles();
        unsubSupabaseConsultations();
        unsubSupabaseMedia();
        unsubSupabaseEpc();
      };
    }
  }, []);

  const updateBranding = async (updated: Partial<SiteBranding>): Promise<boolean> => {
    const next = { ...branding, ...updated };
    const saved = await saveBrandingToSupabase(next);
    if (!saved) {
      return false;
    }
    setBranding(next);
    try {
      localStorage.setItem(BRANDING_STORAGE_KEY, JSON.stringify(next));
    } catch (e) {
      console.warn('Could not save branding to localStorage:', e);
    }
    return true;
  };

  const resetBranding = async (): Promise<boolean> => {
    const saved = await saveBrandingToSupabase(DEFAULT_BRANDING);
    if (!saved) {
      return false;
    }
    setBranding(DEFAULT_BRANDING);
    try {
      localStorage.removeItem(BRANDING_STORAGE_KEY);
    } catch (e) {
      console.warn('Could not reset branding in localStorage:', e);
    }
    return true;
  };

  // EPC Partners State (Main Page)
  const [epcPartners, setEpcPartners] = useState<StrategicPartner[]>(() => {
    try {
      const stored = localStorage.getItem(EPC_PARTNERS_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return INITIAL_STRATEGIC_PARTNERS;
  });

  const [epcSectionConfig, setEpcSectionConfig] = useState<EpcSectionConfig>(() => {
    try {
      const stored = localStorage.getItem(EPC_CONFIG_STORAGE_KEY);
      if (stored) return { ...INITIAL_EPC_CONFIG, ...JSON.parse(stored) };
    } catch {
      // fallback
    }
    return INITIAL_EPC_CONFIG;
  });

  // About Us State (Origin, Story, Leadership, Advisory Board)
  const [aboutInfo, setAboutInfo] = useState<AboutPageInfo>(() => {
    try {
      const stored = localStorage.getItem(ABOUT_INFO_STORAGE_KEY);
      if (stored) return { ...INITIAL_ABOUT_INFO, ...JSON.parse(stored) };
    } catch {
      // fallback
    }
    return INITIAL_ABOUT_INFO;
  });

  const [leadershipHeads, setLeadershipHeads] = useState<LeadershipHead[]>(() => {
    try {
      const stored = localStorage.getItem(LEADERSHIP_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return LEADERSHIP_HEADS;
  });

  const [advisoryMembers, setAdvisoryMembers] = useState<AdvisoryMember[]>(() => {
    try {
      const stored = localStorage.getItem(ADVISORY_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return ADVISORY_BOARD;
  });

  // EPC & About Us LocalStorage synchronization
  useEffect(() => {
    try {
      localStorage.setItem(EPC_PARTNERS_STORAGE_KEY, JSON.stringify(epcPartners));
    } catch (e) {
      console.warn('Could not save epcPartners to localStorage:', e);
    }
  }, [epcPartners]);

  useEffect(() => {
    try {
      localStorage.setItem(EPC_CONFIG_STORAGE_KEY, JSON.stringify(epcSectionConfig));
    } catch (e) {
      console.warn('Could not save epcSectionConfig to localStorage:', e);
    }
  }, [epcSectionConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(ABOUT_INFO_STORAGE_KEY, JSON.stringify(aboutInfo));
    } catch (e) {
      console.warn('Could not save aboutInfo to localStorage:', e);
    }
  }, [aboutInfo]);

  useEffect(() => {
    try {
      localStorage.setItem(LEADERSHIP_STORAGE_KEY, JSON.stringify(leadershipHeads));
    } catch (e) {
      console.warn('Could not save leadershipHeads to localStorage:', e);
    }
  }, [leadershipHeads]);

  useEffect(() => {
    try {
      localStorage.setItem(ADVISORY_STORAGE_KEY, JSON.stringify(advisoryMembers));
    } catch (e) {
      console.warn('Could not save advisoryMembers to localStorage:', e);
    }
  }, [advisoryMembers]);

  // EPC Partners mutation handlers
  const updateEpcPartner = async (id: string, updated: Partial<StrategicPartner>): Promise<boolean> => {
    const next = epcPartners.map((p) => {
      if (p.id === id) {
        const subtitle = updated.subtitle !== undefined ? updated.subtitle : (updated.role !== undefined ? updated.role : p.subtitle);
        return { ...p, ...updated, subtitle, role: subtitle };
      }
      return p;
    });
    const saved = await saveEpcPartnersToSupabase(next);
    if (!saved) return false;
    setEpcPartners(next);
    return true;
  };

  const addEpcPartner = async (partner: Omit<StrategicPartner, 'id'>): Promise<StrategicPartner | null> => {
    const newPartner: StrategicPartner = {
      ...partner,
      id: `epc-${Date.now()}`,
      subtitle: partner.subtitle || partner.role || 'Strategic EPC Partner',
      role: partner.subtitle || partner.role || 'Strategic EPC Partner'
    };
    const next = [...epcPartners, newPartner];
    const saved = await saveEpcPartnersToSupabase(next);
    if (!saved) return null;
    setEpcPartners(next);
    return newPartner;
  };

  const deleteEpcPartner = async (id: string): Promise<boolean> => {
    const next = epcPartners.filter((p) => p.id !== id);
    const saved = await saveEpcPartnersToSupabase(next);
    if (!saved) return false;
    setEpcPartners(next);
    return true;
  };

  const reorderEpcPartners = async (reordered: StrategicPartner[]): Promise<boolean> => {
    const saved = await saveEpcPartnersToSupabase(reordered);
    if (!saved) return false;
    setEpcPartners(reordered);
    return true;
  };

  const resetEpcPartners = async (): Promise<boolean> => {
    const [savedPartners, savedConfig] = await Promise.all([
      saveEpcPartnersToSupabase(INITIAL_STRATEGIC_PARTNERS),
      saveEpcConfigToSupabase(INITIAL_EPC_CONFIG)
    ]);
    if (!savedPartners || !savedConfig) return false;
    setEpcPartners(INITIAL_STRATEGIC_PARTNERS);
    setEpcSectionConfig(INITIAL_EPC_CONFIG);
    try {
      localStorage.removeItem(EPC_PARTNERS_STORAGE_KEY);
      localStorage.removeItem(EPC_CONFIG_STORAGE_KEY);
    } catch (e) {
      console.warn('Could not reset epcPartners in localStorage:', e);
    }
    return true;
  };

  const updateEpcSectionConfig = async (updated: Partial<EpcSectionConfig>): Promise<boolean> => {
    const next = { ...epcSectionConfig, ...updated };
    const saved = await saveEpcConfigToSupabase(next);
    if (!saved) return false;
    setEpcSectionConfig(next);
    return true;
  };

  // About Us Information mutation handlers
  const updateAboutInfo = (updated: Partial<AboutPageInfo>) => {
    setAboutInfo((prev) => {
      const next = { ...prev, ...updated };
      saveAboutInfoToSupabase(next).catch((err) => {
        console.warn('Could not sync About info to Supabase:', err);
      });
      return next;
    });
  };

  const resetAboutInfo = () => {
    setAboutInfo(INITIAL_ABOUT_INFO);
    try {
      localStorage.removeItem(ABOUT_INFO_STORAGE_KEY);
    } catch (e) {
      console.warn('Could not reset aboutInfo in localStorage:', e);
    }
    saveAboutInfoToSupabase(INITIAL_ABOUT_INFO).catch((err) => {
      console.warn('Could not reset About info in Supabase:', err);
    });
  };

  const updateLeadershipHead = (idOrName: string, updated: Partial<LeadershipHead>) => {
    setLeadershipHeads((prev) =>
      prev.map((h) => (h.id === idOrName || h.name === idOrName ? { ...h, ...updated } : h))
    );
  };

  const addLeadershipHead = (head: Omit<LeadershipHead, 'id'>): LeadershipHead => {
    const newHead: LeadershipHead = {
      ...head,
      id: `lead-${Date.now()}`
    };
    setLeadershipHeads((prev) => [...prev, newHead]);
    return newHead;
  };

  const deleteLeadershipHead = (idOrName: string) => {
    setLeadershipHeads((prev) => prev.filter((h) => h.id !== idOrName && h.name !== idOrName));
  };

  const resetLeadershipHeads = () => {
    setLeadershipHeads(LEADERSHIP_HEADS);
    try {
      localStorage.removeItem(LEADERSHIP_STORAGE_KEY);
    } catch (e) {
      console.warn('Could not reset leadershipHeads in localStorage:', e);
    }
  };

  const updateAdvisoryMember = (idOrName: string, updated: Partial<AdvisoryMember>) => {
    setAdvisoryMembers((prev) =>
      prev.map((m) => (m.id === idOrName || m.name === idOrName ? { ...m, ...updated } : m))
    );
  };

  const addAdvisoryMember = (member: Omit<AdvisoryMember, 'id'>): AdvisoryMember => {
    const newMember: AdvisoryMember = {
      ...member,
      id: `adv-${Date.now()}`
    };
    setAdvisoryMembers((prev) => [...prev, newMember]);
    return newMember;
  };

  const deleteAdvisoryMember = (idOrName: string) => {
    setAdvisoryMembers((prev) => prev.filter((m) => m.id !== idOrName && m.name !== idOrName));
  };

  const resetAdvisoryMembers = () => {
    setAdvisoryMembers(ADVISORY_BOARD);
    try {
      localStorage.removeItem(ADVISORY_STORAGE_KEY);
    } catch (e) {
      console.warn('Could not reset advisoryMembers in localStorage:', e);
    }
  };

  // Sync to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
    } catch (e) {
      console.warn('Could not save projects to localStorage:', e);
    }
  }, [projects]);

  useEffect(() => {
    try {
      localStorage.setItem(ARTICLES_STORAGE_KEY, JSON.stringify(articles));
    } catch (e) {
      console.warn('Could not save articles to localStorage:', e);
    }
  }, [articles]);

  useEffect(() => {
    try {
      localStorage.setItem(MEDIA_STORAGE_KEY, JSON.stringify(mediaItems));
    } catch (e) {
      console.warn('Could not save media items to localStorage (quota exceeded):', e);
      try {
        // Fallback: prune oldest items to ensure critical updates are saved
        const pruned = mediaItems.slice(0, 20);
        localStorage.setItem(MEDIA_STORAGE_KEY, JSON.stringify(pruned));
      } catch {
        // Silently preserve in-memory
      }
    }
  }, [mediaItems]);

  useEffect(() => {
    try {
      localStorage.removeItem(CONSULTATIONS_STORAGE_KEY);
    } catch (e) {
      console.warn('Could not save consultations to localStorage:', e);
    }
  }, [consultationRequests]);

  const updateProject = async (id: string, updated: Partial<ProjectCaseStudy>): Promise<boolean> => {
    const existing = projects.find((p) => p.id === id);
    if (!existing) return false;
    const updatedProj = { ...existing, ...updated };
    const saved = await saveProjectToSupabase(updatedProj);
    if (!saved) return false;
    setProjects((prev) => prev.map((p) => (p.id === id ? updatedProj : p)));
    return true;
  };

  const addProject = async (newProject: ProjectCaseStudy): Promise<boolean> => {
    const saved = await saveProjectToSupabase(newProject);
    if (!saved) return false;
    setProjects((prev) => [newProject, ...prev]);
    return true;
  };

  const deleteProject = async (id: string): Promise<boolean> => {
    const saved = await deleteProjectFromSupabase(id);
    if (!saved) return false;
    setProjects((prev) => prev.filter((p) => p.id !== id));
    return true;
  };

  const updateArticle = async (id: string, updated: Partial<JournalArticle>): Promise<boolean> => {
    const existing = articles.find((a) => a.id === id);
    if (!existing) return false;
    const updatedArt = { ...existing, ...updated };
    const saved = await saveArticleToSupabase(updatedArt);
    if (!saved) return false;
    setArticles((prev) => prev.map((a) => (a.id === id ? updatedArt : a)));
    return true;
  };

  const addArticle = async (newArticle: JournalArticle): Promise<boolean> => {
    const saved = await saveArticleToSupabase(newArticle);
    if (!saved) return false;
    setArticles((prev) => [newArticle, ...prev]);
    return true;
  };

  const deleteArticle = async (id: string): Promise<boolean> => {
    const saved = await deleteArticleFromSupabase(id);
    if (!saved) return false;
    setArticles((prev) => prev.filter((a) => a.id !== id));
    return true;
  };

  const uploadImageFile = async (file: File, category: MediaItem['category'] = 'general'): Promise<MediaItem> => {
    const ext = (file.name.split('.').pop() || '').toLowerCase().trim();
    if (ext === 'svg' || (file.type || '').toLowerCase() === 'image/svg+xml') {
      throw new Error('Không hỗ trợ tải lên file SVG vì lý do bảo mật. Vui lòng chọn JPG, PNG, WebP hoặc GIF.');
    }

    const storageResult = await uploadFileToSupabaseStorage(file, 'media', category);
    if (!storageResult || !storageResult.publicUrl) {
      throw new Error('Tải ảnh lên Supabase Storage thất bại. Vui lòng kiểm tra phiên đăng nhập Admin và quyền bucket "media".');
    }

    const newMedia: MediaItem = {
      id: `storage-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      name: storageResult.name || file.name.replace(/\.[^/.]+$/, ''),
      url: storageResult.publicUrl,
      size: storageResult.size,
      dimensions: 'Supabase Storage',
      uploadedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      category
    };

    const metaSaved = await saveMediaItemToSupabase(newMedia);
    if (!metaSaved) {
      throw new Error('Ảnh đã tải lên Storage nhưng chưa lưu được metadata vào database. Vui lòng kiểm tra quyền Admin và thử lại.');
    }

    setMediaItems((prev) => [newMedia, ...prev]);
    return newMedia;
  };

  const addMediaItem = async (item: MediaItem): Promise<boolean> => {
    const saved = await saveMediaItemToSupabase(item);
    if (!saved) return false;
    setMediaItems((prev) => [item, ...prev]);
    return true;
  };

  const updateMediaItem = async (id: string, updated: Partial<MediaItem>): Promise<boolean> => {
    const existing = mediaItems.find((m) => m.id === id);
    if (!existing) return false;
    const next = { ...existing, ...updated };
    const saved = await saveMediaItemToSupabase(next);
    if (!saved) return false;
    setMediaItems((prev) => prev.map((m) => (m.id === id ? next : m)));
    return true;
  };

  const replaceMediaItem = async (id: string, newUrl: string, newName?: string): Promise<boolean> => {
    const existing = mediaItems.find((m) => m.id === id);
    if (!existing) return false;
    const oldUrl = existing.url;
    const nextMedia: MediaItem = {
      ...existing,
      url: newUrl,
      name: newName || existing.name,
      uploadedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    };
    const savedMedia = await saveMediaItemToSupabase(nextMedia);
    if (!savedMedia) return false;
    setMediaItems((prev) => prev.map((m) => (m.id === id ? nextMedia : m)));

    if (oldUrl) {
      const updatedProjects: ProjectCaseStudy[] = [];
      const nextProjects = projects.map((p) => {
        const nextGallery = p.gallery?.map((g) => (g.url === oldUrl ? { ...g, url: newUrl } : g));
        const galleryChanged = nextGallery ? nextGallery.some((g, i) => g.url !== p.gallery![i].url) : false;
        const coverChanged = p.image === oldUrl;
        if (!coverChanged && !galleryChanged) return p;
        const updatedProj = { ...p, image: coverChanged ? newUrl : p.image, gallery: nextGallery ?? p.gallery };
        updatedProjects.push(updatedProj);
        return updatedProj;
      });
      if (updatedProjects.length > 0) {
        const projResults = await Promise.all(updatedProjects.map((p) => saveProjectToSupabase(p)));
        if (projResults.every(Boolean)) {
          setProjects(nextProjects);
        }
      }

      const updatedArticles: JournalArticle[] = [];
      const nextArticles = articles.map((a) => {
        const nextGallery = a.gallery?.map((g) => (g.url === oldUrl ? { ...g, url: newUrl } : g));
        const galleryChanged = nextGallery ? nextGallery.some((g, i) => g.url !== a.gallery![i].url) : false;
        const coverChanged = a.image === oldUrl;
        if (!coverChanged && !galleryChanged) return a;
        const updatedArt = { ...a, image: coverChanged ? newUrl : a.image, gallery: nextGallery ?? a.gallery };
        updatedArticles.push(updatedArt);
        return updatedArt;
      });
      if (updatedArticles.length > 0) {
        const artResults = await Promise.all(updatedArticles.map((a) => saveArticleToSupabase(a)));
        if (artResults.every(Boolean)) {
          setArticles(nextArticles);
        }
      }
    }
    return true;
  };

  const deleteMediaItem = async (id: string): Promise<boolean> => {
    const saved = await deleteMediaItemFromSupabase(id);
    if (!saved) return false;
    setMediaItems((prev) => prev.filter((m) => m.id !== id));
    return true;
  };

  const addConsultationRequest = async (
    request: Omit<ConsultationRequest, 'id' | 'submittedAt'>
  ): Promise<{ ok: boolean; record?: ConsultationRequest; error?: string }> => {
    const newRecord: ConsultationRequest = {
      ...request,
      id: `req-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      submittedAt: new Date().toISOString()
    };
    const saved = await saveConsultationToSupabase(newRecord, true);
    if (!saved) {
      return {
        ok: false,
        error: 'Unable to submit your request right now. Please try again in a moment or contact our hotline directly.'
      };
    }
    if (isAdminAuthenticated) {
      setConsultationRequests((prev) => [newRecord, ...prev]);
    }
    return { ok: true, record: newRecord };
  };

  const updateConsultationStatus = async (id: string, status: ConsultationRequest['status']): Promise<boolean> => {
    const existing = consultationRequests.find((c) => c.id === id);
    if (!existing) return false;
    const updated = { ...existing, status };
    const saved = await saveConsultationToSupabase(updated);
    if (!saved) return false;
    setConsultationRequests((prev) => prev.map((c) => (c.id === id ? updated : c)));
    return true;
  };

  const deleteConsultationRequest = async (id: string): Promise<boolean> => {
    const saved = await deleteConsultationFromSupabase(id);
    if (!saved) return false;
    setConsultationRequests((prev) => prev.filter((c) => c.id !== id));
    return true;
  };

  const { isAdminAuthenticated, loginAdmin, logoutAdmin } = useAdminAuth();

  useEffect(() => {
    let disposed = false;
    const refresh = async () => { const rows = await fetchConsultationsFromSupabase(); if (!disposed && rows) setConsultationRequests(rows); };
    if (!isAdminAuthenticated) { setConsultationRequests([]); return; }
    void refresh();
    const unsubscribe = subscribeToConsultationsRealtime(rows => { if (!disposed) setConsultationRequests(rows); });
    return () => { disposed = true; unsubscribe(); };
  }, [isAdminAuthenticated]);

  const resetToDefaults = () => {
    // Local cache preview reset only — does not delete cloud Supabase records
    setProjects(PROJECT_CASES);
    setArticles(JOURNAL_ARTICLES);
    setMediaItems(INITIAL_MEDIA_ITEMS);
    setBranding(DEFAULT_BRANDING);
    setEpcPartners(INITIAL_STRATEGIC_PARTNERS);
    setEpcSectionConfig(INITIAL_EPC_CONFIG);
    setAboutInfo(INITIAL_ABOUT_INFO);
    setLeadershipHeads(LEADERSHIP_HEADS);
    setAdvisoryMembers(ADVISORY_BOARD);
    try {
      localStorage.removeItem(PROJECTS_STORAGE_KEY);
      localStorage.removeItem(ARTICLES_STORAGE_KEY);
      localStorage.removeItem(MEDIA_STORAGE_KEY);
      localStorage.removeItem(CONSULTATIONS_STORAGE_KEY);
      localStorage.removeItem(BRANDING_STORAGE_KEY);
      localStorage.removeItem(EPC_PARTNERS_STORAGE_KEY);
      localStorage.removeItem(EPC_CONFIG_STORAGE_KEY);
      localStorage.removeItem(ABOUT_INFO_STORAGE_KEY);
      localStorage.removeItem(LEADERSHIP_STORAGE_KEY);
      localStorage.removeItem(ADVISORY_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const toggleProjectHighlight = async (id: string): Promise<boolean> => {
    const existing = projects.find((p) => p.id === id);
    if (!existing) return false;
    const updatedProj = { ...existing, isHighlight: !existing.isHighlight };
    const saved = await saveProjectToSupabase(updatedProj);
    if (!saved) return false;
    const updated = projects.map((p) => (p.id === id ? updatedProj : p));
    setProjects(updated);
    try {
      localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(updated));
    } catch (e) {
      console.warn('Could not save highlighted project to localStorage:', e);
    }
    return true;
  };

  const exportBackupData = (type: 'all' | 'projects' | 'knowledge' = 'all') => {
    const timestamp = new Date().toISOString();
    if (type === 'projects') {
      return {
        backupType: 'projects',
        version: '3.0',
        exportedAt: timestamp,
        count: projects.length,
        projects
      };
    }
    if (type === 'knowledge') {
      return {
        backupType: 'knowledge',
        version: '3.0',
        exportedAt: timestamp,
        count: articles.length,
        articles
      };
    }
    return {
      backupType: 'all',
      version: '3.0',
      exportedAt: timestamp,
      projectsCount: projects.length,
      articlesCount: articles.length,
      projects,
      articles
    };
  };

  const importBackupData = (
    payload: any,
    mode: 'merge' | 'replace' = 'merge'
  ): { success: boolean; projectCount: number; articleCount: number; message: string } => {
    if (!payload || typeof payload !== 'object') {
      return { success: false, projectCount: 0, articleCount: 0, message: 'Invalid JSON backup structure' };
    }

    let importedProjects: ProjectCaseStudy[] = [];
    let importedArticles: JournalArticle[] = [];

    // Check if payload is directly an array
    if (Array.isArray(payload)) {
      if (payload.length > 0 && ('code' in payload[0] || 'facilityType' in payload[0])) {
        importedProjects = payload;
      } else if (payload.length > 0 && ('categorySlug' in payload[0] || 'subtitle' in payload[0])) {
        importedArticles = payload;
      }
    } else {
      if (Array.isArray(payload.projects)) {
        importedProjects = payload.projects;
      }
      if (Array.isArray(payload.articles)) {
        importedArticles = payload.articles;
      }
    }

    if (importedProjects.length === 0 && importedArticles.length === 0) {
      return {
        success: false,
        projectCount: 0,
        articleCount: 0,
        message: 'No valid projects or knowledge articles detected in uploaded backup JSON'
      };
    }

    if (importedProjects.length > 0) {
      if (mode === 'replace') {
        setProjects(importedProjects);
        try {
          localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(importedProjects));
        } catch (e) {
          console.warn('localStorage save failed:', e);
        }
      } else {
        setProjects((prev) => {
          const map = new Map<string, ProjectCaseStudy>();
          prev.forEach((p) => map.set(p.id, p));
          importedProjects.forEach((p) => map.set(p.id, { ...map.get(p.id), ...p }));
          const merged = Array.from(map.values());
          try {
            localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(merged));
          } catch (e) {
            console.warn('localStorage save failed:', e);
          }
          return merged;
        });
      }
    }

    if (importedArticles.length > 0) {
      if (mode === 'replace') {
        setArticles(importedArticles);
        try {
          localStorage.setItem(ARTICLES_STORAGE_KEY, JSON.stringify(importedArticles));
        } catch (e) {
          console.warn('localStorage save failed:', e);
        }
      } else {
        setArticles((prev) => {
          const map = new Map<string, JournalArticle>();
          prev.forEach((a) => map.set(a.id, a));
          importedArticles.forEach((a) => map.set(a.id, { ...map.get(a.id), ...a }));
          const merged = Array.from(map.values());
          try {
            localStorage.setItem(ARTICLES_STORAGE_KEY, JSON.stringify(merged));
          } catch (e) {
            console.warn('localStorage save failed:', e);
          }
          return merged;
        });
      }
    }

    return {
      success: true,
      projectCount: importedProjects.length,
      articleCount: importedArticles.length,
      message: `Successfully ${mode === 'replace' ? 'restored' : 'merged'} ${importedProjects.length} project dossiers and ${importedArticles.length} knowledge articles into active system.`
    };
  };

  return (
    <DataContext.Provider
      value={{
        projects,
        articles,
        mediaItems,
        consultationRequests,
        branding,
        updateBranding,
        resetBranding,
        updateProject,
        addProject,
        deleteProject,
        updateArticle,
        addArticle,
        deleteArticle,
        uploadImageFile,
        addMediaItem,
        updateMediaItem,
        replaceMediaItem,
        deleteMediaItem,
        addConsultationRequest,
        updateConsultationStatus,
        deleteConsultationRequest,
        resetToDefaults,
        toggleProjectHighlight,
        exportBackupData,
        importBackupData,
        isAdminAuthenticated,
        loginAdmin,
        logoutAdmin,

        // EPC Partners
        epcPartners,
        updateEpcPartner,
        addEpcPartner,
        deleteEpcPartner,
        reorderEpcPartners,
        resetEpcPartners,
        epcSectionConfig,
        updateEpcSectionConfig,

        // About Us Page Content & Teams
        aboutInfo,
        updateAboutInfo,
        resetAboutInfo,
        leadershipHeads,
        updateLeadershipHead,
        addLeadershipHead,
        deleteLeadershipHead,
        resetLeadershipHeads,
        advisoryMembers,
        updateAdvisoryMember,
        addAdvisoryMember,
        deleteAdvisoryMember,
        resetAdvisoryMembers
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

export const useData = () => {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
};
