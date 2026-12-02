using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.ServiceProcess;
using System.Threading;
using System.Threading.Tasks;
using Bonjour;
using ConnectivityConstants;
using WahooDirconManager;

namespace OpenBike;

public class OpenBikeManager
{
	private bool isBonjourEnabled;

	private DNSSDEventManager eventManager;

	private DNSSDService mainService;

	private DNSSDService browser;

	public Dictionary<string, ResolveData> services;

	public OpenBikeManager()
	{
		isBonjourEnabled = GetNetworkState();
		_ = isBonjourEnabled;
	}

	private bool GetNetworkState()
	{
		ServiceController[] array = ServiceController.GetServices();
		ServiceController[] array2 = array;
		foreach (ServiceController serviceController in array2)
		{
			if (serviceController.ServiceName == "Bonjour Service" && serviceController.Status == ServiceControllerStatus.Running)
			{
				return true;
			}
		}
		return false;
	}

	public void OBM_Initialize()
	{
		if (isBonjourEnabled)
		{
			eventManager = (DNSSDEventManager)Activator.CreateInstance(Marshal.GetTypeFromCLSID(new Guid("BEEB932A-8D4A-4619-AEFE-A836F988B221")));
			new ComAwareEventInfo(typeof(_IDNSSDEvents_Event), "ServiceFound").AddEventHandler(eventManager, new _IDNSSDEvents_ServiceFoundEventHandler(ServiceFound));
			new ComAwareEventInfo(typeof(_IDNSSDEvents_Event), "ServiceLost").AddEventHandler(eventManager, new _IDNSSDEvents_ServiceLostEventHandler(ServiceLost));
			new ComAwareEventInfo(typeof(_IDNSSDEvents_Event), "ServiceResolved").AddEventHandler(eventManager, new _IDNSSDEvents_ServiceResolvedEventHandler(ServiceResolved));
			new ComAwareEventInfo(typeof(_IDNSSDEvents_Event), "OperationFailed").AddEventHandler(eventManager, new _IDNSSDEvents_OperationFailedEventHandler(OperationFailed));
			mainService = (DNSSDService)Activator.CreateInstance(Marshal.GetTypeFromCLSID(new Guid("24CD4DE9-FF84-4701-9DC1-9B69E0D1090A")));
			services = new Dictionary<string, ResolveData>();
		}
	}

	public void OBM_StartScan()
	{
		try
		{
			if (isBonjourEnabled)
			{
				browser = mainService.Browse((DNSSDFlags)0, 0u, "_openbikecontrol._tcp.", null, eventManager);
			}
		}
		catch (Exception)
		{
			OBM_StopScan();
		}
	}

	public void OBM_StopScan()
	{
		try
		{
			if (isBonjourEnabled && browser != null)
			{
				browser.Stop();
			}
		}
		catch (Exception)
		{
		}
	}

	private void OperationFailed(DNSSDService service, DNSSDError error)
	{
		throw new NotImplementedException();
	}

	private void ServiceResolved(DNSSDService service, DNSSDFlags flags, uint ifIndex, string fullname, string hostName, ushort port, TXTRecord record)
	{
		using Task<IPAddress[]> task = Dns.GetHostAddressesAsync(hostName);
		IPAddress iPAddress = task.Result.FirstOrDefault((IPAddress a) => a.AddressFamily == AddressFamily.InterNetwork);
		if (iPAddress != null && iPAddress.ToString().Length >= 5)
		{
			FOpenBikeDataStruct openBikeStruct = default(FOpenBikeDataStruct);
			openBikeStruct.Initialize();
			openBikeStruct.ipAddress = iPAddress.ToString();
			openBikeStruct.hostName = hostName;
			openBikeStruct.port = port;
			DelegateCallbacks.OpenBikeDataCallback(openBikeStruct);
		}
	}

	private void ServiceLost(DNSSDService browser, DNSSDFlags flags, uint ifIndex, string serviceName, string regType, string domain)
	{
	}

	private void ServiceFound(DNSSDService browser, DNSSDFlags flags, uint ifIndex, string serviceName, string regType, string domain)
	{
		if (regType.Equals("_openbikecontrol._tcp."))
		{
			string key = serviceName.Replace(" ", "-") + ".local.";
			ResolveData resolveData = new ResolveData();
			resolveData.InterfaceIndex = ifIndex;
			resolveData.ServiceName = serviceName;
			resolveData.RegistrationType = regType;
			resolveData.Domain = domain;
			if (!services.ContainsKey(key))
			{
				services.Add(key, resolveData);
			}
			browser.Resolve(flags, ifIndex, serviceName, regType, domain, eventManager);
		}
	}

	public void Log(string msg)
	{
		if (Constants.isDebugMode && DelegateCallbacks.LoggerCallback != null)
		{
			DelegateCallbacks.LoggerCallback($"OBCManager::{msg} // ThreadID:: {Thread.CurrentThread.ManagedThreadId}");
		}
	}
}
