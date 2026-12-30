// drawn to match the sketched icons: same canvas and line width as IconCustomers, slightly uneven lines
export default function IconFinances(props) {
  return (
    <svg viewBox="0 0 880 1193" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" {...props}>
      {/* front bill, with its inner border */}
      <path pathLength="1" d="M148 484C250 477 340 489 445 482C550 476 650 487 733 480C744 480 750 486 750 497C745 580 755 690 749 782C749 793 743 799 732 799C630 806 540 794 440 801C340 807 240 795 149 801C138 801 131 795 131 784C137 690 126 590 132 500C131 490 137 484 148 484Z" />
      <path pathLength="1" d="M164 513C260 507 350 517 445 511C550 506 640 516 717 510C724 600 714 690 720 769C620 776 540 765 440 772C340 777 250 766 162 772C167 690 157 600 164 513Z" />
      {/* bill behind */}
      <path pathLength="1" d="M170 479C300 441 480 401 652 357C664 354 672 359 675 370C681 405 692 440 697 477" />
      <path pathLength="1" d="M268 477C390 441 520 414 640 384C645 413 655 444 660 478" />
      {/* coin and dollar sign */}
      <path pathLength="1" d="M441 556C491 553 528 592 526 641C527 692 489 726 440 727C390 729 353 690 355 641C354 593 392 557 441 556Z" />
      <path pathLength="1" d="M474 609C464 594 446 588 430 591C411 594 402 607 407 621C413 638 436 639 452 645C473 652 481 665 475 679C468 693 449 697 434 694C419 691 409 684 403 673" />
      <path pathLength="1" d="M440 572C443 620 437 665 441 712" />
      {/* lines of print */}
      <path pathLength="1" d="M206 628C238 623 270 632 306 627" />
      <path pathLength="1" d="M208 660C230 656 256 664 282 659" />
      <path pathLength="1" d="M576 628C608 623 640 632 676 627" />
      <path pathLength="1" d="M600 660C624 656 650 664 674 659" />
    </svg>
  )
}
