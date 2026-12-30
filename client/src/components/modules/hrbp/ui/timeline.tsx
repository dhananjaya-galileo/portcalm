"use client";

import React from 'react';
import { CheckCircle, Clock, Edit } from 'lucide-react';

export interface TimelineItem {
  id: string;
  title: string;
  description: string;
  date: string;
  icon?: React.ReactNode;
  color?: 'blue' | 'green' | 'red' | 'amber' | 'gray';
}

interface TimelineProps {
  items: TimelineItem[];
}

export function Timeline({ items }: TimelineProps) {
  const getIcon = (icon?: React.ReactNode, color: 'blue' | 'green' | 'red' | 'amber' | 'gray' = 'gray') => {
    if (icon) return icon;
    
    const iconProps = { className: `h-4 w-4 text-${color}-500` };
    
    switch (color) {
      case 'green':
        return <CheckCircle {...iconProps} />;
      case 'amber':
        return <Clock {...iconProps} />;
      case 'blue':
        return <Edit {...iconProps} />;
      default:
        return <CheckCircle {...iconProps} />;
    }
  };

  const getColorClasses = (color: 'blue' | 'green' | 'red' | 'amber' | 'gray' = 'gray') => {
    switch (color) {
      case 'blue':
        return {
          bg: 'bg-blue-100',
          text: 'text-blue-600',
          border: 'border-blue-200',
          line: 'bg-blue-300'
        };
      case 'green':
        return {
          bg: 'bg-green-100',
          text: 'text-green-600',
          border: 'border-green-200',
          line: 'bg-green-300'
        };
      case 'red':
        return {
          bg: 'bg-red-100',
          text: 'text-red-600',
          border: 'border-red-200',
          line: 'bg-red-300'
        };
      case 'amber':
        return {
          bg: 'bg-amber-100',
          text: 'text-amber-600',
          border: 'border-amber-200',
          line: 'bg-amber-300'
        };
      default:
        return {
          bg: 'bg-gray-100',
          text: 'text-gray-600',
          border: 'border-gray-200',
          line: 'bg-gray-300'
        };
    }
  };

  return (
    <div className="relative">
      {items.map((item, index) => {
        const color = item.color || 'gray';
        const colorClasses = getColorClasses(color);
        
        return (
          <div key={item.id} className="relative pb-8">
            {index !== items.length - 1 && (
              <div
                className={`absolute left-6 top-12 -ml-px h-full w-0.5 ${colorClasses.line}`}
                aria-hidden="true"
              />
            )}
            <div className="relative flex items-start space-x-3">
              <div className="relative">
                <div
                  className={`h-12 w-12 rounded-full flex items-center justify-center ring-8 ring-white ${colorClasses.bg} ${colorClasses.border}`}
                >
                  {getIcon(item.icon, color)}
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div>
                  <div className="text-sm">
                    <span className={`font-medium ${colorClasses.text}`}>
                      {item.title}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm text-gray-500">{item.date}</p>
                </div>
                <div className="mt-2 text-sm text-gray-700">
                  <p>{item.description}</p>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}