// "use client";

// import { useEffect, useState } from "react";
// import { useNotificationStore } from "@/store/notification/notification.store";
// import { formatDistanceToNow } from "date-fns";
// import { AlertCircle, Clock, Info, CheckCircle, Bell, CheckCheck } from "lucide-react";
// import { Button } from "@/components/ui/button";
// import { Card } from "@/components/ui/card";
// import { Badge } from "@/components/ui/badge";
// import { Skeleton } from "@/components/ui/skeleton";
// import { cn } from "@/lib/utils";
// import Link from "next/link";
// import { useRouter } from "next/navigation";

// export default function NotificationsPage() {
//   const router = useRouter();
//   const { 
//     notifications, 
//     isLoading, 
//     fetchNotifications, 
//     markAsRead,
//     markAllAsRead,
//     unreadCount 
//   } = useNotificationStore();
  
//   const [isMarkingAll, setIsMarkingAll] = useState(false);

//   useEffect(() => {
//     fetchNotifications();
//   }, []);

//   const getNotificationIcon = (type: string, priority: string) => {
//     if (priority === "high" || type === "urgent") {
//       return <AlertCircle className="h-5 w-5 text-red-500" />;
//     }
//     if (priority === "medium" || type === "warning") {
//       return <Clock className="h-5 w-5 text-yellow-500" />;
//     }
//     return <Info className="h-5 w-5 text-blue-500" />;
//   };

//   const getPriorityBadge = (priority: string) => {
//     switch (priority) {
//       case "high":
//         return <Badge className="bg-red-100 text-red-800 border-red-200">High</Badge>;
//       case "medium":
//         return <Badge className="bg-yellow-100 text-yellow-800 border-yellow-200">Medium</Badge>;
//       default:
//         return <Badge className="bg-blue-100 text-blue-800 border-blue-200">Low</Badge>;
//     }
//   };

//   const handleNotificationClick = async (notification: any) => {
//     if (!notification.isRead) {
//       await markAsRead(notification.id);
//     }
//     // Navigate based on notification type
//     if (notification.employeeId) {
//       router.push(`/employees/${notification.employeeId}`);
//     } else if (notification.metadata?.link) {
//       router.push(notification.metadata.link);
//     }
//   };

//   const handleMarkAllAsRead = async () => {
//     setIsMarkingAll(true);
//     try {
//       await markAllAsRead();
//     } finally {
//       setIsMarkingAll(false);
//     }
//   };

//   if (isLoading) {
//     return (
//       <div className="container mx-auto py-8 px-4 max-w-4xl">
//         <div className="flex items-center justify-between mb-6">
//           <h1 className="text-2xl font-bold">Notifications</h1>
//           <Skeleton className="h-10 w-32" />
//         </div>
//         <div className="space-y-4">
//           {[1, 2, 3, 4, 5].map((i) => (
//             <Card key={i} className="p-4">
//               <div className="flex items-start gap-4">
//                 <Skeleton className="h-10 w-10 rounded-full" />
//                 <div className="flex-1">
//                   <Skeleton className="h-5 w-48 mb-2" />
//                   <Skeleton className="h-4 w-full mb-2" />
//                   <Skeleton className="h-3 w-24" />
//                 </div>
//               </div>
//             </Card>
//           ))}
//         </div>
//       </div>
//     );
//   }

//   return (
//     <div className="container mx-auto py-8 px-4 max-w-4xl">
//       <div className="flex items-center justify-between mb-6">
//         <div className="flex items-center gap-3">
//           <h1 className="text-2xl font-bold">Notifications</h1>
//           <Badge variant="outline" className="text-sm">
//             Total: {notifications.length}
//           </Badge>
//           {unreadCount > 0 && (
//             <Badge className="bg-blue-100 text-blue-800 border-blue-200">
//               {unreadCount} unread
//             </Badge>
//           )}
//         </div>
        
//         {unreadCount > 0 && (
//           <Button
//             onClick={handleMarkAllAsRead}
//             disabled={isMarkingAll}
//             className="bg-blue-600 hover:bg-blue-700 text-white"
//           >
//             <CheckCheck className="h-4 w-4 mr-2" />
//             {isMarkingAll ? "Marking..." : "Mark All as Read"}
//           </Button>
//         )}
//       </div>

//       {notifications.length === 0 ? (
//         <Card className="p-12 text-center">
//           <div className="flex flex-col items-center">
//             <div className="h-16 w-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
//               <Bell className="h-8 w-8 text-gray-400" />
//             </div>
//             <h3 className="text-lg font-medium text-gray-900 mb-1">
//               All caught up!
//             </h3>
//             <p className="text-sm text-gray-500">
//               You have no notifications at the moment
//             </p>
//           </div>
//         </Card>
//       ) : (
//         <div className="space-y-3">
//           {notifications.map((notification) => (
//             <Card
//               key={notification.id}
//               className={cn(
//                 "p-4 transition-all hover:shadow-md cursor-pointer",
//                 !notification.isRead && "border-l-4 border-l-blue-500 bg-blue-50/30"
//               )}
//               onClick={() => handleNotificationClick(notification)}
//             >
//               <div className="flex items-start gap-4">
//                 <div className="flex-shrink-0 mt-1">
//                   {getNotificationIcon(notification.type, notification.priority)}
//                 </div>
//                 <div className="flex-1">
//                   <div className="flex items-start justify-between mb-1">
//                     <div className="flex items-center gap-2 flex-wrap">
//                       <h3
//                         className={cn(
//                           "text-base",
//                           !notification.isRead ? "font-semibold text-gray-900" : "font-medium text-gray-700"
//                         )}
//                       >
//                         {notification.title}
//                       </h3>
//                       {getPriorityBadge(notification.priority)}
//                       {notification.isActionRequired && (
//                         <Badge variant="outline" className="border-orange-200 text-orange-700 bg-orange-50">
//                           Action Required
//                         </Badge>
//                       )}
//                     </div>
//                     <span className="text-xs text-gray-400 whitespace-nowrap ml-2">
//                       {formatDistanceToNow(new Date(notification.createdAt), {
//                         addSuffix: true,
//                       })}
//                     </span>
//                   </div>
//                   <p className="text-sm text-gray-600 mb-2">
//                     {notification.message}
//                   </p>
//                   {(notification.candidateName || notification.employeeId) && (
//                     <div className="flex items-center gap-2 text-xs text-gray-500">
//                       {notification.candidateName && (
//                         <span>Candidate: {notification.candidateName}</span>
//                       )}
//                       {notification.employeeId && (
//                         <Badge variant="secondary" className="text-xs">
//                           Employee ID: {notification.employeeId}
//                         </Badge>
//                       )}
//                     </div>
//                   )}
//                   {notification.metadata && Object.keys(notification.metadata).length > 0 && (
//                     <div className="mt-2 text-xs text-gray-400">
//                       {Object.entries(notification.metadata).map(([key, value]) => (
//                         <span key={key} className="mr-3">
//                           {key}: {String(value)}
//                         </span>
//                       ))}
//                     </div>
//                   )}
//                 </div>
//                 {!notification.isRead && (
//                   <div className="flex-shrink-0 self-center">
//                     <div className="h-2 w-2 rounded-full bg-blue-600" />
//                   </div>
//                 )}
//               </div>
//             </Card>
//           ))}
//         </div>
//       )}
//     </div>
//   );
// }