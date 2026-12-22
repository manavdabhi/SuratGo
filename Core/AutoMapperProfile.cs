using AutoMapper;
using Core.Domain;
using Core.Request;
using Core.Response;

namespace Core
{
    public class AutoMapperProfile : Profile
    {
        public AutoMapperProfile()
        {
            // Request -> Domain ignores Id, so a client can never choose or change a primary key.
            CreateMap<TransportModeRequest, TransportMode>().ForMember(d => d.Id, o => o.Ignore());
            CreateMap<TransportMode, TransportModeResponse>();

            // Stop: modes and "verified" are handled by the controller
            CreateMap<StopRequest, Stop>()
                .ForMember(d => d.Id, o => o.Ignore());
            CreateMap<Stop, StopResponse>()
                .ForMember(d => d.Transport_mode_ids, o => o.Ignore())
                .ForMember(d => d.Mark_verified, o => o.Ignore());

            // Route: start/end stop and length come from the route's stops, not from the form
            CreateMap<RouteRequest, Route>()
                .ForMember(d => d.Id, o => o.Ignore())
                .ForMember(d => d.Origin_stop_id, o => o.Ignore())
                .ForMember(d => d.Destination_stop_id, o => o.Ignore())
                .ForMember(d => d.Total_distance_km, o => o.Ignore());
            CreateMap<Route, RouteResponse>()
                .ForMember(d => d.Mark_verified, o => o.Ignore());

            // Timetable: times travel as "HH:mm" text
            CreateMap<RouteFrequencyRequest, RouteFrequency>()
                .ForMember(d => d.Id, o => o.Ignore())
                .ForMember(d => d.Window_start, o => o.MapFrom(s => TimeOnly.ParseExact(s.Window_start, "HH:mm")))
                .ForMember(d => d.Window_end, o => o.MapFrom(s => TimeOnly.ParseExact(s.Window_end, "HH:mm")));
            CreateMap<RouteFrequency, RouteFrequencyResponse>()
                .ForMember(d => d.Window_start, o => o.MapFrom(s => s.Window_start.ToString("HH:mm")))
                .ForMember(d => d.Window_end, o => o.MapFrom(s => s.Window_end.ToString("HH:mm")))
                .ForMember(d => d.Both_directions, o => o.Ignore());

            CreateMap<FareRuleRequest, FareRule>()
                .ForMember(d => d.Id, o => o.Ignore())
                .ForMember(d => d.Effective_from, o => o.MapFrom(s => s.Effective_from!.Value));
            CreateMap<FareRule, FareRuleResponse>();

            CreateMap<NoticeRequest, Notice>()
                .ForMember(d => d.Id, o => o.Ignore())
                .ForMember(d => d.Starts_at, o => o.MapFrom(s => s.Starts_at!.Value));
            CreateMap<Notice, NoticeResponse>();
        }
    }
}
