// app/executive/dashboard/page.tsx
"use client";

import React, { useState, useEffect } from 'react';
import { StatsCard } from '../ui/stats-card';
import ReusableTable from '../ui/data-table';
import { getAllCandidateByExecutive } from '../../../../api/executives/index';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Search, Filter, Download, Eye, CheckCircle, XCircle } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { CandidateOnboardingStatus } from '@/types/candidate-onboarding-status';

// Define candidate type
interface Candidate {
  id: string;
  name: string;
  email: string;
  phone: string;
  position: string;
  division: string;
  status: 'PENDING' | 'APPROVED' | 'REVERTED' | 'IN_REVIEW';
  submittedDate: string;
  lastUpdated: string;
  reviewer: string;
  remarks?: string;
}

type CandidateStatus = 'PENDING' | 'APPROVED' | 'REVERTED' | 'ALL';

// Status badge component
const StatusBadge = ({ status }: { status: string }) => {
  const config = {
    PENDING: { bg: 'bg-amber-100', text: 'text-amber-800', label: 'Pending' },
    APPROVED: { bg: 'bg-emerald-100', text: 'text-emerald-800', label: 'Approved' },
    REVERTED: { bg: 'bg-rose-100', text: 'text-rose-800', label: 'Reverted' },
    IN_REVIEW: { bg: 'bg-blue-100', text: 'text-blue-800', label: 'In Review' },
  };

  const { bg, text, label } = config[status as keyof typeof config] || config.PENDING;

  return (
    <span className={`px-3 py-1 rounded-full text-xs font-medium ${bg} ${text}`}>
      {label}
    </span>
  );
};

// Action buttons component
const ActionButtons = ({ candidate }: { candidate: Candidate }) => {
  const handleView = () => {
    // console.log('View candidate:', candidate.id);
    // Implement view logic
  };

  const handleApprove = () => {
    // console.log('Approve candidate:', candidate.id);
    // Implement approve logic
  };

  const handleRevert = () => {
    // console.log('Revert candidate:', candidate.id);
    // Implement revert logic
  };

  return (
    <div className="flex gap-2">
      <Button
        variant="outline"
        size="sm"
        onClick={handleView}
        className="h-8 px-2"
      >
        <Eye className="h-4 w-4" />
      </Button>

      {candidate.status === 'PENDING' && (
        <>
          <Button
            variant="default"
            size="sm"
            onClick={handleApprove}
            className="h-8 px-2 bg-emerald-600 hover:bg-emerald-700"
          >
            <CheckCircle className="h-4 w-4" />
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={handleRevert}
            className="h-8 px-2"
          >
            <XCircle className="h-4 w-4" />
          </Button>
        </>
      )}
    </div>
  );
};

export default function ExecutiveDashboardPage() {
  const [activeTab, setActiveTab] = useState<CandidateStatus>('ALL');
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [filteredCandidates, setFilteredCandidates] = useState<Candidate[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [stats, setStats] = useState({
    all: 0,
    pending: 0,
    approved: 0,
    reverted: 0,
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [divisionFilter, setDivisionFilter] = useState('all');

  // Fetch candidates data
  const fetchCandidates = async (status?: CandidateStatus) => {
    setIsLoading(true);
    try {
      const response = await getAllCandidateByExecutive(
        status as unknown as CandidateOnboardingStatus
      );

      if (response.success) {
        const data = response.data || [];
        setCandidates(data);
        calculateStats(data);
        filterCandidates(data, activeTab, searchQuery, divisionFilter);
      }
    } catch (error) {
      console.error('Error fetching candidates:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Calculate statistics
  const calculateStats = (data: Candidate[]) => {
    const stats = {
      all: data.length,
      pending: data.filter(c => c.status === 'PENDING').length,
      approved: data.filter(c => c.status === 'APPROVED').length,
      reverted: data.filter(c => c.status === 'REVERTED').length,
    };
    setStats(stats);
  };

  // Filter candidates based on active tab, search, and division
  const filterCandidates = (
    data: Candidate[],
    tab: CandidateStatus,
    search: string,
    division: string
  ) => {
    let filtered = [...data];

    // Apply status filter
    if (tab !== 'ALL') {
      filtered = filtered.filter(candidate => candidate.status === tab);
    }

    // Apply search filter
    if (search) {
      const query = search.toLowerCase();
      filtered = filtered.filter(candidate =>
        candidate.name.toLowerCase().includes(query) ||
        candidate.email.toLowerCase().includes(query) ||
        candidate.position.toLowerCase().includes(query) ||
        candidate.division.toLowerCase().includes(query)
      );
    }

    // Apply division filter
    if (division !== 'all') {
      filtered = filtered.filter(candidate => candidate.division === division);
    }

    setFilteredCandidates(filtered);
  };

  // Initial fetch
  useEffect(() => {
    fetchCandidates();
  }, []);

  // Update filtered candidates when filters change
  useEffect(() => {
    filterCandidates(candidates, activeTab, searchQuery, divisionFilter);
  }, [activeTab, searchQuery, divisionFilter, candidates]);

  // Table columns configuration
  const columns = [
    {
      key: 'name',
      header: 'Candidate Name',
      render: (item: Candidate) => (
        <div className="space-y-1">
          <div className="font-medium">{item.name}</div>
          <div className="text-sm text-gray-500">{item.email}</div>
        </div>
      ),
    },
    {
      key: 'position',
      header: 'Position',
    },
    {
      key: 'division',
      header: 'Division',
    },
    {
      key: 'status',
      header: 'Status',
      render: (item: Candidate) => <StatusBadge status={item.status} />,
    },
    {
      key: 'submittedDate',
      header: 'Submitted Date',
      render: (item: Candidate) => new Date(item.submittedDate).toLocaleDateString(),
    },
    {
      key: 'reviewer',
      header: 'Reviewer',
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (item: Candidate) => <ActionButtons candidate={item} />,
      className: 'text-right',
    },
  ];

  // Get unique divisions for filter
  const divisions = ['all', ...new Set(candidates.map(c => c.division))];

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Candidate Management</h1>
          <p className="text-gray-600">
            Monitor and manage all onboarding candidates
          </p>
        </div>
        <Button className="gap-2">
          <Download className="h-4 w-4" />
          Export Report
        </Button>
      </div>

      {/* Stats Cards */}
      <StatsCard
        title="Total Candidates"
        count={stats.all}
        type="all"
        trend={12}
        href="/candidates"
        isLoading={isLoading}
      />

      <StatsCard
        title="Pending Review"
        count={stats.pending}
        type="pending"
        trend={-5}
        href="/candidates/pending"
        isLoading={isLoading}
      />

      <StatsCard
        title="Approved"
        count={stats.approved}
        type="approved"
        trend={18}
        href="/candidates/approved"
        isLoading={isLoading}
      />

      <StatsCard
        title="Reverted"
        count={stats.reverted}
        type="reverted"
        trend={2}
        href="/candidates/reverted"
        isLoading={isLoading}
      />


      {/* Filters and Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <CardTitle>
                {activeTab === 'ALL' ? 'All Candidates' : `${activeTab} Candidates`}
              </CardTitle>
              <CardDescription>
                Showing {filteredCandidates.length} of {candidates.length} candidates
              </CardDescription>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
              {/* Search */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                <Input
                  placeholder="Search candidates..."
                  className="pl-9 w-full"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              {/* Division Filter */}
              <Select value={divisionFilter} onValueChange={setDivisionFilter}>
                <SelectTrigger className="w-full sm:w-[180px]">
                  <Filter className="h-4 w-4 mr-2" />
                  <SelectValue placeholder="Filter by Division" />
                </SelectTrigger>
                <SelectContent>
                  {divisions.map((division) => (
                    <SelectItem key={division} value={division}>
                      {division === 'all' ? 'All Divisions' : division}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {/* Status Tabs */}
          <div className="flex border-b mb-6">
            {(['ALL', 'PENDING', 'APPROVED', 'REVERTED'] as CandidateStatus[]).map((tab) => (
              <button
                key={tab}
                className={`px-4 py-2 font-medium transition-colors ${activeTab === tab
                    ? 'text-blue-600 border-b-2 border-blue-600'
                    : 'text-gray-600 hover:text-gray-900'
                  }`}
                onClick={() => setActiveTab(tab)}
              >
                {tab === 'ALL' ? 'All' : tab}
                {tab !== 'ALL' && (
                  <span className="ml-2 px-2 py-0.5 text-xs rounded-full bg-gray-100">
                    {stats[tab.toLowerCase() as keyof typeof stats]}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Table */}
          <ReusableTable
            data={filteredCandidates}
            columns={columns}
            loading={isLoading}
            emptyMessage={`No ${activeTab.toLowerCase()} candidates found`}
            // onRowClick={(candidate) => console.log('Row clicked:', candidate)}
            hoverEffect={true}
            striped={true}
            headerClassName="bg-gradient-to-r from-blue-50/50 to-blue-50/30"
          />
        </CardContent>
      </Card>
    </div>
  );
}