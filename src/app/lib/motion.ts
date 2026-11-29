import type { Transition, Variants } from 'framer-motion'

export const EASE_SOFT = [0.22, 1, 0.36, 1] as const

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
  mass: 0.7,
}

export const SPRING_SMOOTH: Transition = {
  type: 'spring',
  stiffness: 280,
  damping: 28,
  mass: 0.9,
}

export const SPRING_PANEL: Transition = {
  type: 'spring',
  stiffness: 320,
  damping: 34,
  mass: 0.85,
}

export const staggerContainer: Variants = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.025,
      delayChildren: 0.02,
    },
  },
}

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: {
    opacity: 1,
    y: 0,
    transition: SPRING_SNAPPY,
  },
}

export const pageVariants: Variants = {
  initial: { opacity: 0, y: 8 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.2, ease: EASE_SOFT },
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: { duration: 0.14, ease: EASE_SOFT },
  },
}

export const panelVariants: Variants = {
  initial: { opacity: 0, x: 28 },
  animate: { opacity: 1, x: 0, transition: SPRING_PANEL },
  exit: { opacity: 0, x: 28, transition: SPRING_SMOOTH },
}

export const panelViewVariants: Variants = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: SPRING_SMOOTH },
  exit: { opacity: 0, y: -6, transition: SPRING_SNAPPY },
}

export const trackSwapVariants: Variants = {
  initial: { opacity: 0, scale: 0.96 },
  animate: { opacity: 1, scale: 1, transition: SPRING_SMOOTH },
  exit: { opacity: 0, scale: 1.04, transition: { duration: 0.12, ease: EASE_SOFT } },
}

export const floatPlayVariants: Variants = {
  hidden: { opacity: 0, y: 8, scale: 0.92 },
  show: { opacity: 1, y: 0, scale: 1, transition: SPRING_SNAPPY },
}

export const cardVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: SPRING_SNAPPY },
  hover: { y: -3, scale: 1.015, transition: SPRING_SNAPPY },
}

export const cardHover = {
  y: -3,
  scale: 1.015,
  transition: SPRING_SNAPPY,
}

export const controlTap = {
  whileHover: { scale: 1.04 },
  whileTap: { scale: 0.94 },
  transition: SPRING_SNAPPY,
}
